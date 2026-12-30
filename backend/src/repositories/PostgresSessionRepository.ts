import { and, asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import {
  clocks,
  participants,
  scenes,
  sessionEvents,
  sessions,
  type ClockRow,
  type ParticipantRow,
  type SceneRow,
  type SessionEventRow,
  type SessionRow,
} from '../db/schema.js';
import type {
  ClockRecord,
  ClockSegments,
  ParticipantRecord,
  SceneMood,
  SceneRecord,
  SessionEventRecord,
  SessionRecord,
  SessionState,
} from '../domain/session/types.js';
import { normalizeInviteCode } from '../security/inviteCode.js';
import type {
  ActivateSceneResult,
  AddEventInput,
  AddParticipantRepoInput,
  AppendCampaignEntitiesInput,
  AppendCampaignEntitiesResult,
  CreateClockInput,
  CreateSessionRepoInput,
  CreateSessionRepoResult,
  DeleteClockResult,
  SessionRepository,
  SetMoodResult,
  TickClockResult,
  ToggleClockVisibilityResult,
} from './SessionRepository.js';

function toClockSegments(value: number): ClockSegments {
  if (value === 4 || value === 6 || value === 8) {
    return value;
  }
  throw new Error(`Valor inesperado de segments no banco de dados: ${value}`);
}

function mapSessionRow(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    inviteCode: row.inviteCode,
    title: row.title,
    systemName: row.systemName,
    activeSceneId: row.activeSceneId,
    currentMood: row.currentMood,
    gmSecretHash: row.gmSecretHash,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapParticipantRow(row: ParticipantRow): ParticipantRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    nickname: row.nickname,
    role: row.role,
    isOnline: row.isOnline,
    lastSeenAt: row.lastSeenAt,
  };
}

function mapSceneRow(row: SceneRow): SceneRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    title: row.title,
    mood: row.mood,
    audioUrl: row.audioUrl,
    gmNotes: row.gmNotes,
    sortOrder: row.sortOrder,
  };
}

function mapClockRow(row: ClockRow): ClockRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    title: row.title,
    segments: toClockSegments(row.segments),
    filled: row.filled,
    visibility: row.visibility,
    createdAt: row.createdAt,
  };
}

function mapEventRow(row: SessionEventRow): SessionEventRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    actorName: row.actorName,
    type: row.type,
    payload: structuredClone(row.payload),
    visibility: row.visibility,
    createdAt: row.createdAt,
  };
}

export class PostgresSessionRepository implements SessionRepository {
  public readonly storageMode = 'postgres' as const;

  constructor(private readonly db: Database) {}

  private async loadFullState(
    dbOrTx: Pick<Database, 'select'>,
    sessionRow: SessionRow,
  ): Promise<SessionState> {
    const [participantRows, sceneRows, clockRows, eventRows] = await Promise.all([
      dbOrTx
        .select()
        .from(participants)
        .where(eq(participants.sessionId, sessionRow.id))
        .orderBy(asc(participants.lastSeenAt)),
      dbOrTx
        .select()
        .from(scenes)
        .where(eq(scenes.sessionId, sessionRow.id))
        .orderBy(asc(scenes.sortOrder)),
      dbOrTx
        .select()
        .from(clocks)
        .where(eq(clocks.sessionId, sessionRow.id))
        .orderBy(asc(clocks.createdAt)),
      dbOrTx
        .select()
        .from(sessionEvents)
        .where(eq(sessionEvents.sessionId, sessionRow.id))
        .orderBy(asc(sessionEvents.createdAt)),
    ]);

    return {
      session: mapSessionRow(sessionRow),
      participants: participantRows.map(mapParticipantRow),
      scenes: sceneRows.map(mapSceneRow),
      clocks: clockRows.map(mapClockRow),
      events: eventRows.map(mapEventRow),
    };
  }

  public async inviteCodeExists(inviteCode: string): Promise<boolean> {
    const normalized = normalizeInviteCode(inviteCode);
    const rows = await this.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.inviteCode, normalized))
      .limit(1);
    return rows.length > 0;
  }

  public async createSession(
    input: CreateSessionRepoInput,
  ): Promise<CreateSessionRepoResult> {
    const normalizedCode = normalizeInviteCode(input.inviteCode);

    return this.db.transaction(async (tx) => {
      const initialMood = input.initialScenes[0]?.mood ?? 'prep';

      const [createdSession] = await tx
        .insert(sessions)
        .values({
          inviteCode: normalizedCode,
          title: input.title,
          systemName: input.systemName,
          activeSceneId: null,
          currentMood: initialMood,
          gmSecretHash: input.gmSecretHash,
        })
        .returning();

      if (!createdSession) {
        throw new Error('Falha ao criar sessão no PostgreSQL.');
      }

      const [gmParticipantRow] = await tx
        .insert(participants)
        .values({
          sessionId: createdSession.id,
          nickname: input.gmNickname,
          role: 'gm',
          isOnline: false,
        })
        .returning();

      if (!gmParticipantRow) {
        throw new Error('Falha ao criar participante Mestre no PostgreSQL.');
      }

      let sceneRows: SceneRow[] = [];
      let finalSessionRow = createdSession;

      if (input.initialScenes.length > 0) {
        sceneRows = await tx
          .insert(scenes)
          .values(
            input.initialScenes.map((scene, index) => ({
              sessionId: createdSession.id,
              title: scene.title,
              mood: scene.mood,
              audioUrl: scene.audioUrl,
              gmNotes: scene.gmNotes,
              sortOrder: index,
            })),
          )
          .returning();

        const firstScene = sceneRows[0];
        if (firstScene) {
          const [updatedSession] = await tx
            .update(sessions)
            .set({
              activeSceneId: firstScene.id,
              currentMood: firstScene.mood,
              updatedAt: new Date(),
            })
            .where(eq(sessions.id, createdSession.id))
            .returning();

          if (updatedSession) {
            finalSessionRow = updatedSession;
          }
        }
      }

      let clockRows: ClockRow[] = [];
      if (input.initialClocks.length > 0) {
        clockRows = await tx
          .insert(clocks)
          .values(
            input.initialClocks.map((clock) => ({
              sessionId: createdSession.id,
              title: clock.title,
              segments: clock.segments,
              filled: 0,
              visibility: clock.visibility,
            })),
          )
          .returning();
      }

      const gmParticipant = mapParticipantRow(gmParticipantRow);
      return {
        gmParticipant,
        state: {
          session: mapSessionRow(finalSessionRow),
          participants: [gmParticipant],
          scenes: sceneRows
            .map(mapSceneRow)
            .sort((a, b) => a.sortOrder - b.sortOrder),
          clocks: clockRows.map(mapClockRow),
          events: [],
        },
      };
    });
  }

  public async getSessionStateById(sessionId: string): Promise<SessionState | null> {
    const [sessionRow] = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);

    if (!sessionRow) {
      return null;
    }

    return this.loadFullState(this.db, sessionRow);
  }

  public async getSessionStateByInviteCode(
    inviteCode: string,
  ): Promise<SessionState | null> {
    const normalized = normalizeInviteCode(inviteCode);
    const [sessionRow] = await this.db
      .select()
      .from(sessions)
      .where(eq(sessions.inviteCode, normalized))
      .limit(1);

    if (!sessionRow) {
      return null;
    }

    return this.loadFullState(this.db, sessionRow);
  }

  public async findParticipantById(
    sessionId: string,
    participantId: string,
  ): Promise<ParticipantRecord | null> {
    const [row] = await this.db
      .select()
      .from(participants)
      .where(
        and(
          eq(participants.sessionId, sessionId),
          eq(participants.id, participantId),
        ),
      )
      .limit(1);

    return row ? mapParticipantRow(row) : null;
  }

  public async addParticipant(
    input: AddParticipantRepoInput,
  ): Promise<ParticipantRecord | null> {
    return this.db.transaction(async (tx) => {
      const [sessionExists] = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.id, input.sessionId))
        .limit(1);

      if (!sessionExists) {
        return null;
      }

      const [row] = await tx
        .insert(participants)
        .values({
          sessionId: input.sessionId,
          nickname: input.nickname,
          role: input.role,
          isOnline: input.isOnline ?? false,
        })
        .returning();

      await tx
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, input.sessionId));

      return row ? mapParticipantRow(row) : null;
    });
  }

  public async setParticipantOnline(
    sessionId: string,
    participantId: string,
    isOnline: boolean,
  ): Promise<ParticipantRecord | null> {
    const [row] = await this.db
      .update(participants)
      .set({
        isOnline,
        lastSeenAt: new Date(),
      })
      .where(
        and(
          eq(participants.sessionId, sessionId),
          eq(participants.id, participantId),
        ),
      )
      .returning();

    return row ? mapParticipantRow(row) : null;
  }

  public async listParticipants(sessionId: string): Promise<ParticipantRecord[]> {
    const rows = await this.db
      .select()
      .from(participants)
      .where(eq(participants.sessionId, sessionId))
      .orderBy(asc(participants.lastSeenAt));
    return rows.map(mapParticipantRow);
  }

  public async appendCampaignEntities(
    sessionId: string,
    input: AppendCampaignEntitiesInput,
  ): Promise<AppendCampaignEntitiesResult | null> {
    return this.db.transaction(async (tx) => {
      const [sessionRow] = await tx
        .select()
        .from(sessions)
        .where(eq(sessions.id, sessionId))
        .limit(1);

      if (!sessionRow) {
        return null;
      }

      const [maxOrderRow] = await tx
        .select({
          maxOrder: sql<number>`coalesce(max(${scenes.sortOrder}), -1)`,
        })
        .from(scenes)
        .where(eq(scenes.sessionId, sessionId));

      const baseOrder = Number(maxOrderRow?.maxOrder ?? -1) + 1;

      let addedSceneRows: SceneRow[] = [];
      if (input.scenes.length > 0) {
        addedSceneRows = await tx
          .insert(scenes)
          .values(
            input.scenes.map((scene, index) => ({
              sessionId,
              title: scene.title,
              mood: scene.mood,
              audioUrl: scene.audioUrl,
              gmNotes: scene.gmNotes,
              sortOrder: baseOrder + index,
            })),
          )
          .returning();
      }

      let addedClockRows: ClockRow[] = [];
      if (input.clocks.length > 0) {
        addedClockRows = await tx
          .insert(clocks)
          .values(
            input.clocks.map((clock) => ({
              sessionId,
              title: clock.title,
              segments: clock.segments,
              filled: 0,
              visibility: clock.visibility,
            })),
          )
          .returning();
      }

      let updatedSessionRow = sessionRow;
      const firstNewScene = addedSceneRows[0];
      const [refreshed] = await tx
        .update(sessions)
        .set({
          activeSceneId:
            sessionRow.activeSceneId ?? firstNewScene?.id ?? null,
          currentMood:
            sessionRow.activeSceneId === null && firstNewScene
              ? firstNewScene.mood
              : sessionRow.currentMood,
          updatedAt: new Date(),
        })
        .where(eq(sessions.id, sessionId))
        .returning();

      if (refreshed) {
        updatedSessionRow = refreshed;
      }

      const state = await this.loadFullState(tx, updatedSessionRow);
      return {
        addedScenes: addedSceneRows.map(mapSceneRow),
        addedClocks: addedClockRows.map(mapClockRow),
        state,
      };
    });
  }

  public async activateScene(
    sessionId: string,
    sceneId: string,
    actorName: string,
  ): Promise<ActivateSceneResult | null> {
    return this.db.transaction(async (tx) => {
      const [sceneRow] = await tx
        .select()
        .from(scenes)
        .where(and(eq(scenes.sessionId, sessionId), eq(scenes.id, sceneId)))
        .limit(1);

      if (!sceneRow) {
        return null;
      }

      const [updatedSession] = await tx
        .update(sessions)
        .set({
          activeSceneId: sceneRow.id,
          currentMood: sceneRow.mood,
          updatedAt: new Date(),
        })
        .where(eq(sessions.id, sessionId))
        .returning();

      if (!updatedSession) {
        return null;
      }

      const [eventRow] = await tx
        .insert(sessionEvents)
        .values({
          sessionId,
          actorName,
          type: 'scene_changed',
          payload: {
            sceneId: sceneRow.id,
            sceneTitle: sceneRow.title,
            mood: sceneRow.mood,
          },
          visibility: 'public',
        })
        .returning();

      if (!eventRow) {
        throw new Error('Falha ao gravar evento scene_changed.');
      }

      return {
        session: mapSessionRow(updatedSession),
        scene: mapSceneRow(sceneRow),
        event: mapEventRow(eventRow),
      };
    });
  }

  public async setMood(
    sessionId: string,
    mood: SceneMood,
  ): Promise<SetMoodResult | null> {
    const [updatedSession] = await this.db
      .update(sessions)
      .set({
        currentMood: mood,
        updatedAt: new Date(),
      })
      .where(eq(sessions.id, sessionId))
      .returning();

    return updatedSession ? { session: mapSessionRow(updatedSession) } : null;
  }

  public async createClock(
    sessionId: string,
    input: CreateClockInput,
  ): Promise<ClockRecord | null> {
    return this.db.transaction(async (tx) => {
      const [sessionExists] = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.id, sessionId))
        .limit(1);

      if (!sessionExists) {
        return null;
      }

      const [row] = await tx
        .insert(clocks)
        .values({
          sessionId,
          title: input.title,
          segments: input.segments,
          filled: 0,
          visibility: input.visibility,
        })
        .returning();

      await tx
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, sessionId));

      return row ? mapClockRow(row) : null;
    });
  }

  public async tickClock(
    sessionId: string,
    clockId: string,
    delta: 1 | -1,
    actorName: string,
  ): Promise<TickClockResult | null> {
    return this.db.transaction(async (tx) => {
      const [clockRow] = await tx
        .select()
        .from(clocks)
        .where(and(eq(clocks.sessionId, sessionId), eq(clocks.id, clockId)))
        .limit(1);

      if (!clockRow) {
        return null;
      }

      const previousFilled = clockRow.filled;
      const nextFilled = Math.max(
        0,
        Math.min(clockRow.segments, previousFilled + delta),
      );

      const [updatedClock] = await tx
        .update(clocks)
        .set({ filled: nextFilled })
        .where(eq(clocks.id, clockRow.id))
        .returning();

      if (!updatedClock) {
        return null;
      }

      const [eventRow] = await tx
        .insert(sessionEvents)
        .values({
          sessionId,
          actorName,
          type: 'clock_updated',
          payload: {
            clockId: updatedClock.id,
            clockTitle: updatedClock.title,
            previousFilled,
            filled: nextFilled,
            segments: updatedClock.segments,
            delta,
          },
          visibility: updatedClock.visibility === 'hidden' ? 'gm_only' : 'public',
        })
        .returning();

      await tx
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, sessionId));

      if (!eventRow) {
        throw new Error('Falha ao gravar evento clock_updated.');
      }

      return {
        clock: mapClockRow(updatedClock),
        previousFilled,
        event: mapEventRow(eventRow),
      };
    });
  }

  public async toggleClockVisibility(
    sessionId: string,
    clockId: string,
  ): Promise<ToggleClockVisibilityResult | null> {
    return this.db.transaction(async (tx) => {
      const [clockRow] = await tx
        .select()
        .from(clocks)
        .where(and(eq(clocks.sessionId, sessionId), eq(clocks.id, clockId)))
        .limit(1);

      if (!clockRow) {
        return null;
      }

      const previousVisibility = clockRow.visibility;
      const nextVisibility = previousVisibility === 'public' ? 'hidden' : 'public';

      const [updatedClock] = await tx
        .update(clocks)
        .set({ visibility: nextVisibility })
        .where(eq(clocks.id, clockRow.id))
        .returning();

      const [updatedSession] = await tx
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, sessionId))
        .returning();

      if (!updatedClock || !updatedSession) {
        return null;
      }

      const state = await this.loadFullState(tx, updatedSession);
      return {
        clock: mapClockRow(updatedClock),
        previousVisibility,
        state,
      };
    });
  }

  public async deleteClock(
    sessionId: string,
    clockId: string,
  ): Promise<DeleteClockResult | null> {
    return this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(clocks)
        .where(and(eq(clocks.sessionId, sessionId), eq(clocks.id, clockId)))
        .returning();

      if (!deleted) {
        return null;
      }

      await tx
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, sessionId));

      return { deletedClock: mapClockRow(deleted) };
    });
  }

  public async addEvent(
    sessionId: string,
    input: AddEventInput,
  ): Promise<SessionEventRecord | null> {
    return this.db.transaction(async (tx) => {
      const [sessionExists] = await tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.id, sessionId))
        .limit(1);

      if (!sessionExists) {
        return null;
      }

      const [eventRow] = await tx
        .insert(sessionEvents)
        .values({
          sessionId,
          actorName: input.actorName,
          type: input.type,
          payload: input.payload,
          visibility: input.visibility,
        })
        .returning();

      await tx
        .update(sessions)
        .set({ updatedAt: new Date() })
        .where(eq(sessions.id, sessionId));

      return eventRow ? mapEventRow(eventRow) : null;
    });
  }
}
