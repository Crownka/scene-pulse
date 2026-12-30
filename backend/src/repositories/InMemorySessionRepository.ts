import { randomUUID } from 'node:crypto';
import type {
  ClockRecord,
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

interface StoredSessionBucket {
  session: SessionRecord;
  participants: ParticipantRecord[];
  scenes: SceneRecord[];
  clocks: ClockRecord[];
  events: SessionEventRecord[];
}

function cloneDate(value: Date | string): Date | string {
  return value instanceof Date ? new Date(value.getTime()) : value;
}

function cloneSession(session: SessionRecord): SessionRecord {
  return {
    ...session,
    createdAt: cloneDate(session.createdAt),
    updatedAt: cloneDate(session.updatedAt),
  };
}

function cloneParticipant(p: ParticipantRecord): ParticipantRecord {
  return {
    ...p,
    lastSeenAt: cloneDate(p.lastSeenAt),
  };
}

function cloneScene(s: SceneRecord): SceneRecord {
  return { ...s };
}

function cloneClock(c: ClockRecord): ClockRecord {
  return {
    ...c,
    createdAt: cloneDate(c.createdAt),
  };
}

function cloneEvent(e: SessionEventRecord): SessionEventRecord {
  return {
    ...e,
    payload: structuredClone(e.payload),
    createdAt: cloneDate(e.createdAt),
  };
}

function snapshotBucket(bucket: StoredSessionBucket): SessionState {
  return {
    session: cloneSession(bucket.session),
    participants: bucket.participants.map(cloneParticipant),
    scenes: [...bucket.scenes]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(cloneScene),
    clocks: bucket.clocks.map(cloneClock),
    events: bucket.events.map(cloneEvent),
  };
}

export class InMemorySessionRepository implements SessionRepository {
  public readonly storageMode = 'memory' as const;

  private readonly byId = new Map<string, StoredSessionBucket>();
  private readonly idByInviteCode = new Map<string, string>();

  public async inviteCodeExists(inviteCode: string): Promise<boolean> {
    return this.idByInviteCode.has(normalizeInviteCode(inviteCode));
  }

  public async createSession(
    input: CreateSessionRepoInput,
  ): Promise<CreateSessionRepoResult> {
    const normalizedCode = normalizeInviteCode(input.inviteCode);
    if (this.idByInviteCode.has(normalizedCode)) {
      throw new Error(`Código de convite já existe: ${normalizedCode}`);
    }

    const now = new Date();
    const sessionId = randomUUID();

    const scenes: SceneRecord[] = input.initialScenes.map((scene, index) => ({
      id: randomUUID(),
      sessionId,
      title: scene.title,
      mood: scene.mood,
      audioUrl: scene.audioUrl,
      gmNotes: scene.gmNotes,
      sortOrder: index,
    }));

    const firstScene = scenes[0] ?? null;
    const session: SessionRecord = {
      id: sessionId,
      inviteCode: normalizedCode,
      title: input.title,
      systemName: input.systemName,
      activeSceneId: firstScene?.id ?? null,
      currentMood: firstScene?.mood ?? 'prep',
      gmSecretHash: input.gmSecretHash,
      createdAt: now,
      updatedAt: now,
    };

    const gmParticipant: ParticipantRecord = {
      id: randomUUID(),
      sessionId,
      nickname: input.gmNickname,
      role: 'gm',
      isOnline: false,
      lastSeenAt: now,
    };

    const clocks: ClockRecord[] = input.initialClocks.map((clock) => ({
      id: randomUUID(),
      sessionId,
      title: clock.title,
      segments: clock.segments,
      filled: 0,
      visibility: clock.visibility,
      createdAt: now,
    }));

    const bucket: StoredSessionBucket = {
      session,
      participants: [gmParticipant],
      scenes,
      clocks,
      events: [],
    };

    this.byId.set(sessionId, bucket);
    this.idByInviteCode.set(normalizedCode, sessionId);

    return {
      state: snapshotBucket(bucket),
      gmParticipant: cloneParticipant(gmParticipant),
    };
  }

  public async getSessionStateById(sessionId: string): Promise<SessionState | null> {
    const bucket = this.byId.get(sessionId);
    return bucket ? snapshotBucket(bucket) : null;
  }

  public async getSessionStateByInviteCode(
    inviteCode: string,
  ): Promise<SessionState | null> {
    const sessionId = this.idByInviteCode.get(normalizeInviteCode(inviteCode));
    if (!sessionId) {
      return null;
    }
    return this.getSessionStateById(sessionId);
  }

  public async findParticipantById(
    sessionId: string,
    participantId: string,
  ): Promise<ParticipantRecord | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }
    const found = bucket.participants.find((p) => p.id === participantId);
    return found ? cloneParticipant(found) : null;
  }

  public async addParticipant(
    input: AddParticipantRepoInput,
  ): Promise<ParticipantRecord | null> {
    const bucket = this.byId.get(input.sessionId);
    if (!bucket) {
      return null;
    }

    const now = new Date();
    const participant: ParticipantRecord = {
      id: randomUUID(),
      sessionId: input.sessionId,
      nickname: input.nickname,
      role: input.role,
      isOnline: input.isOnline ?? false,
      lastSeenAt: now,
    };

    bucket.participants.push(participant);
    bucket.session.updatedAt = now;
    return cloneParticipant(participant);
  }

  public async setParticipantOnline(
    sessionId: string,
    participantId: string,
    isOnline: boolean,
  ): Promise<ParticipantRecord | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }
    const participant = bucket.participants.find((p) => p.id === participantId);
    if (!participant) {
      return null;
    }

    participant.isOnline = isOnline;
    participant.lastSeenAt = new Date();
    return cloneParticipant(participant);
  }

  public async listParticipants(sessionId: string): Promise<ParticipantRecord[]> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return [];
    }
    return bucket.participants.map(cloneParticipant);
  }

  public async appendCampaignEntities(
    sessionId: string,
    input: AppendCampaignEntitiesInput,
  ): Promise<AppendCampaignEntitiesResult | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    const now = new Date();
    const maxSortOrder = bucket.scenes.reduce(
      (max, scene) => Math.max(max, scene.sortOrder),
      -1,
    );

    const addedScenes: SceneRecord[] = input.scenes.map((scene, index) => ({
      id: randomUUID(),
      sessionId,
      title: scene.title,
      mood: scene.mood,
      audioUrl: scene.audioUrl,
      gmNotes: scene.gmNotes,
      sortOrder: maxSortOrder + 1 + index,
    }));

    const addedClocks: ClockRecord[] = input.clocks.map((clock) => ({
      id: randomUUID(),
      sessionId,
      title: clock.title,
      segments: clock.segments,
      filled: 0,
      visibility: clock.visibility,
      createdAt: now,
    }));

    bucket.scenes.push(...addedScenes);
    bucket.clocks.push(...addedClocks);

    if (bucket.session.activeSceneId === null && addedScenes[0]) {
      bucket.session.activeSceneId = addedScenes[0].id;
      bucket.session.currentMood = addedScenes[0].mood;
    }

    bucket.session.updatedAt = now;

    return {
      addedScenes: addedScenes.map(cloneScene),
      addedClocks: addedClocks.map(cloneClock),
      state: snapshotBucket(bucket),
    };
  }

  public async activateScene(
    sessionId: string,
    sceneId: string,
    actorName: string,
  ): Promise<ActivateSceneResult | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }
    const scene = bucket.scenes.find((s) => s.id === sceneId);
    if (!scene) {
      return null;
    }

    const now = new Date();
    bucket.session.activeSceneId = scene.id;
    bucket.session.currentMood = scene.mood;
    bucket.session.updatedAt = now;

    const event: SessionEventRecord = {
      id: randomUUID(),
      sessionId,
      actorName,
      type: 'scene_changed',
      payload: {
        sceneId: scene.id,
        sceneTitle: scene.title,
        mood: scene.mood,
      },
      visibility: 'public',
      createdAt: now,
    };

    bucket.events.push(event);

    return {
      session: cloneSession(bucket.session),
      scene: cloneScene(scene),
      event: cloneEvent(event),
    };
  }

  public async setMood(
    sessionId: string,
    mood: SceneMood,
  ): Promise<SetMoodResult | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    bucket.session.currentMood = mood;
    bucket.session.updatedAt = new Date();

    return {
      session: cloneSession(bucket.session),
    };
  }

  public async createClock(
    sessionId: string,
    input: CreateClockInput,
  ): Promise<ClockRecord | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    const now = new Date();
    const clock: ClockRecord = {
      id: randomUUID(),
      sessionId,
      title: input.title,
      segments: input.segments,
      filled: 0,
      visibility: input.visibility,
      createdAt: now,
    };

    bucket.clocks.push(clock);
    bucket.session.updatedAt = now;
    return cloneClock(clock);
  }

  public async tickClock(
    sessionId: string,
    clockId: string,
    delta: 1 | -1,
    actorName: string,
  ): Promise<TickClockResult | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    const clock = bucket.clocks.find((c) => c.id === clockId);
    if (!clock) {
      return null;
    }

    const previousFilled = clock.filled;
    const nextFilled = Math.max(0, Math.min(clock.segments, previousFilled + delta));
    const now = new Date();

    clock.filled = nextFilled;
    bucket.session.updatedAt = now;

    const event: SessionEventRecord = {
      id: randomUUID(),
      sessionId,
      actorName,
      type: 'clock_updated',
      payload: {
        clockId: clock.id,
        clockTitle: clock.title,
        previousFilled,
        filled: nextFilled,
        segments: clock.segments,
        delta,
      },
      visibility: clock.visibility === 'hidden' ? 'gm_only' : 'public',
      createdAt: now,
    };

    bucket.events.push(event);

    return {
      clock: cloneClock(clock),
      previousFilled,
      event: cloneEvent(event),
    };
  }

  public async toggleClockVisibility(
    sessionId: string,
    clockId: string,
  ): Promise<ToggleClockVisibilityResult | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    const clock = bucket.clocks.find((c) => c.id === clockId);
    if (!clock) {
      return null;
    }

    const previousVisibility = clock.visibility;
    clock.visibility = previousVisibility === 'public' ? 'hidden' : 'public';
    bucket.session.updatedAt = new Date();

    return {
      clock: cloneClock(clock),
      previousVisibility,
      state: snapshotBucket(bucket),
    };
  }

  public async deleteClock(
    sessionId: string,
    clockId: string,
  ): Promise<DeleteClockResult | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    const index = bucket.clocks.findIndex((c) => c.id === clockId);
    if (index === -1) {
      return null;
    }

    const [deletedClock] = bucket.clocks.splice(index, 1);
    if (!deletedClock) {
      return null;
    }

    bucket.session.updatedAt = new Date();
    return { deletedClock: cloneClock(deletedClock) };
  }

  public async addEvent(
    sessionId: string,
    input: AddEventInput,
  ): Promise<SessionEventRecord | null> {
    const bucket = this.byId.get(sessionId);
    if (!bucket) {
      return null;
    }

    const now = new Date();
    const event: SessionEventRecord = {
      id: randomUUID(),
      sessionId,
      actorName: input.actorName,
      type: input.type,
      payload: structuredClone(input.payload),
      visibility: input.visibility,
      createdAt: now,
    };

    bucket.events.push(event);
    bucket.session.updatedAt = now;
    return cloneEvent(event);
  }
}
