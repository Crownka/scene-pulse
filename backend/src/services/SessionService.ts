import {
  DiceEngineError,
  rollNarrativePool,
  rollStandardDice,
  type NarrativeEffect,
  type NarrativePosition,
  type NarrativeRollResult,
  type RngFn,
  type StandardDiceRollResult,
} from '../domain/dice/diceEngine.js';
import {
  exportSessionMarkdown,
  MarkdownInputError,
  parseCampaignMarkdown,
  type MarkdownWarning,
} from '../domain/markdown/index.js';
import type {
  ClockRecord,
  ClockSegments,
  ClockVisibility,
  EventVisibility,
  GmSessionProjection,
  ParticipantRecord,
  ParticipantRole,
  PlayerSceneRecord,
  PlayerSessionProjection,
  ProjectedSessionState,
  SafeSessionRecord,
  SceneMood,
  SceneRecord,
  SessionEventRecord,
} from '../domain/session/types.js';
import { projectSessionForRole } from '../domain/session/visibilityFilter.js';
import type { SessionRepository } from '../repositories/SessionRepository.js';
import {
  generateGmSecret,
  generateInviteCode,
  hashGmSecret,
  normalizeInviteCode,
  verifyGmSecret,
  type TokenService,
  type VerifiedParticipantToken,
} from '../security/index.js';
import { loadDemoScenarioMarkdown } from './demoScenario.js';
import { AppError } from './errors.js';

export interface CreateSessionInput {
  title?: string;
  systemName?: string;
  gmNickname: string;
  markdown?: string;
}

export interface CreateSessionOutput {
  session: SafeSessionRecord;
  gmSecret: string;
  token: string;
  warnings: MarkdownWarning[];
  participant: ParticipantRecord;
  state: GmSessionProjection;
}

export interface CreateDemoSessionOutput {
  session: SafeSessionRecord;
  gmSecret: string;
  gmToken: string;
  playerInviteCode: string;
  state: GmSessionProjection;
  warnings: MarkdownWarning[];
}

export interface JoinSessionInput {
  nickname: string;
  gmSecret?: string;
  role?: ParticipantRole;
}

export interface JoinSessionOutput {
  token: string;
  participant: ParticipantRecord;
  state: ProjectedSessionState;
  sessionId: string;
  participants: ParticipantRecord[];
}

export interface ImportMarkdownOutput {
  sessionId: string;
  gmState: GmSessionProjection;
  playerState: PlayerSessionProjection;
  warnings: MarkdownWarning[];
}

export interface ExportMarkdownOutput {
  markdown: string;
  filename: string;
}

export interface ActivateSceneOutput {
  session: SafeSessionRecord;
  gmScene: SceneRecord;
  playerScene: PlayerSceneRecord;
  event: SessionEventRecord;
}

export interface SetMoodOutput {
  currentMood: SceneMood;
  session: SafeSessionRecord;
}

export interface CreateClockServiceInput {
  title: string;
  segments: ClockSegments;
  visibility: ClockVisibility;
}

export interface TickClockOutput {
  clock: ClockRecord;
  previousFilled: number;
  event: SessionEventRecord;
}

export interface ToggleClockVisibilityOutput {
  clock: ClockRecord;
  previousVisibility: ClockVisibility;
  gmState: GmSessionProjection;
  playerState: PlayerSessionProjection;
}

export type DiceRollServiceInput =
  | {
      mode: 'narrative';
      poolSize: number;
      position: NarrativePosition;
      effect: NarrativeEffect;
      label?: string;
      secret?: boolean;
    }
  | {
      mode: 'standard';
      expression: string;
      label?: string;
      secret?: boolean;
    };

export interface DiceRollServiceOutput {
  mode: 'narrative' | 'standard';
  roll: NarrativeRollResult | StandardDiceRollResult;
  event: SessionEventRecord;
  secret: boolean;
}

export interface AddNoteServiceInput {
  text: string;
  visibility?: EventVisibility;
}

export interface SessionServiceOptions {
  rng?: RngFn;
  demoMarkdownLoader?: () => Promise<string>;
}

const MAX_INVITE_CODE_RETRIES = 10;

function stripSecretFromSession(
  session: { gmSecretHash: string } & SafeSessionRecord,
): SafeSessionRecord {
  const { gmSecretHash: _removed, ...safe } = session;
  return safe;
}

function stripGmNotesFromScene(scene: SceneRecord): PlayerSceneRecord {
  const { gmNotes: _removed, ...publicScene } = scene;
  return publicScene;
}

function slugifyFilename(title: string, includePrivate: boolean): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  const safeBase = base.length > 0 ? base : 'scene-pulse-session';
  return `${safeBase}-${includePrivate ? 'gm' : 'public'}.md`;
}

export class SessionService {
  private readonly rng?: RngFn;
  private readonly demoMarkdownLoader: () => Promise<string>;

  constructor(
    private readonly repository: SessionRepository,
    private readonly tokenService: TokenService,
    options?: SessionServiceOptions,
  ) {
    this.rng = options?.rng;
    this.demoMarkdownLoader =
      options?.demoMarkdownLoader ?? loadDemoScenarioMarkdown;
  }

  private assertGm(auth: VerifiedParticipantToken, message: string): void {
    if (auth.role !== 'gm') {
      throw new AppError(403, 'FORBIDDEN_GM_ONLY', message);
    }
  }

  private async generateUniqueInviteCode(): Promise<string> {
    for (let attempt = 0; attempt < MAX_INVITE_CODE_RETRIES; attempt += 1) {
      const candidate = generateInviteCode();
      const exists = await this.repository.inviteCodeExists(candidate);
      if (!exists) {
        return candidate;
      }
    }
    throw new AppError(
      500,
      'INVITE_CODE_GENERATION_FAILED',
      'Não foi possível gerar um código de convite único. Tente novamente.',
    );
  }

  public async createSession(
    input: CreateSessionInput,
  ): Promise<CreateSessionOutput> {
    let warnings: MarkdownWarning[] = [];
    let parsedTitle: string | undefined;
    let parsedSystemName: string | undefined;
    let initialScenes: {
      title: string;
      mood: SceneMood;
      audioUrl: string | null;
      gmNotes: string;
    }[] = [];
    let initialClocks: {
      title: string;
      segments: ClockSegments;
      visibility: ClockVisibility;
    }[] = [];

    if (input.markdown !== undefined && input.markdown.trim().length > 0) {
      try {
        const parsed = parseCampaignMarkdown(input.markdown);
        parsedTitle = parsed.title;
        parsedSystemName = parsed.systemName;
        warnings = parsed.warnings;
        initialScenes = parsed.scenes.map((scene) => ({
          title: scene.title,
          mood: scene.mood,
          audioUrl: scene.audioUrl,
          gmNotes: scene.gmNotes,
        }));
        initialClocks = parsed.clocks.map((clock) => ({
          title: clock.title,
          segments: clock.segments,
          visibility: clock.visibility,
        }));
      } catch (error) {
        if (error instanceof MarkdownInputError) {
          throw new AppError(400, error.code, error.message);
        }
        throw error;
      }
    }

    const title = input.title?.trim() || parsedTitle;
    const systemName = input.systemName?.trim() || parsedSystemName;

    if (!title) {
      throw new AppError(
        400,
        'MISSING_TITLE',
        'Informe o título da sessão ou um roteiro Markdown contendo título.',
      );
    }

    if (!systemName) {
      throw new AppError(
        400,
        'MISSING_SYSTEM_NAME',
        'Informe o sistema da sessão ou um roteiro Markdown contendo "system".',
      );
    }

    const inviteCode = await this.generateUniqueInviteCode();
    const gmSecret = generateGmSecret();
    const gmSecretHash = await hashGmSecret(gmSecret);

    const { state, gmParticipant } = await this.repository.createSession({
      inviteCode,
      title,
      systemName,
      gmSecretHash,
      gmNickname: input.gmNickname.trim(),
      initialScenes,
      initialClocks,
    });

    const token = this.tokenService.signToken({
      sessionId: state.session.id,
      participantId: gmParticipant.id,
      role: 'gm',
      nickname: gmParticipant.nickname,
    });

    const projected = projectSessionForRole(state, 'gm');

    return {
      session: projected.session,
      gmSecret,
      token,
      warnings,
      participant: gmParticipant,
      state: projected,
    };
  }

  public async createDemoSession(
    gmNickname = 'Mestre',
  ): Promise<CreateDemoSessionOutput> {
    const demoMarkdown = await this.demoMarkdownLoader();
    const created = await this.createSession({
      gmNickname,
      markdown: demoMarkdown,
    });

    return {
      session: created.session,
      gmSecret: created.gmSecret,
      gmToken: created.token,
      playerInviteCode: created.session.inviteCode,
      state: created.state,
      warnings: created.warnings,
    };
  }

  public async joinSession(
    inviteCode: string,
    input: JoinSessionInput,
  ): Promise<JoinSessionOutput> {
    const normalizedCode = normalizeInviteCode(inviteCode);
    const existing = await this.repository.getSessionStateByInviteCode(
      normalizedCode,
    );

    if (!existing) {
      throw new AppError(
        404,
        'SESSION_NOT_FOUND',
        `Sessão com código "${normalizedCode}" não encontrada.`,
      );
    }

    const providedSecret = input.gmSecret?.trim();
    const wantsGm = input.role === 'gm' || (providedSecret !== undefined && providedSecret.length > 0);
    let role: ParticipantRole = 'player';

    if (wantsGm) {
      if (!providedSecret) {
        throw new AppError(
          401,
          'INVALID_GM_SECRET',
          'Segredo do Mestre (gmSecret) é obrigatório para entrar como Mestre.',
        );
      }

      const validSecret = await verifyGmSecret(
        providedSecret,
        existing.session.gmSecretHash,
      );
      if (!validSecret) {
        throw new AppError(
          401,
          'INVALID_GM_SECRET',
          'Segredo do Mestre inválido.',
        );
      }
      role = 'gm';
    }

    const participant = await this.repository.addParticipant({
      sessionId: existing.session.id,
      nickname: input.nickname.trim(),
      role,
    });

    if (!participant) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    const updatedState = await this.repository.getSessionStateById(
      existing.session.id,
    );
    if (!updatedState) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    const token = this.tokenService.signToken({
      sessionId: updatedState.session.id,
      participantId: participant.id,
      role,
      nickname: participant.nickname,
    });

    return {
      token,
      participant,
      state: projectSessionForRole(updatedState, role),
      sessionId: updatedState.session.id,
      participants: [...updatedState.participants],
    };
  }

  public async getSessionSnapshot(
    inviteCode: string,
    auth: VerifiedParticipantToken,
  ): Promise<ProjectedSessionState> {
    const normalizedCode = normalizeInviteCode(inviteCode);
    const state = await this.repository.getSessionStateByInviteCode(normalizedCode);

    if (!state) {
      throw new AppError(
        404,
        'SESSION_NOT_FOUND',
        `Sessão com código "${normalizedCode}" não encontrada.`,
      );
    }

    if (state.session.id !== auth.sessionId) {
      throw new AppError(
        403,
        'FORBIDDEN_SESSION_MISMATCH',
        'Seu token não pertence a esta sessão.',
      );
    }

    return projectSessionForRole(state, auth.role);
  }

  public async importMarkdown(
    inviteCode: string,
    auth: VerifiedParticipantToken,
    markdown: string,
  ): Promise<ImportMarkdownOutput> {
    const normalizedCode = normalizeInviteCode(inviteCode);
    const state = await this.repository.getSessionStateByInviteCode(normalizedCode);

    if (!state) {
      throw new AppError(
        404,
        'SESSION_NOT_FOUND',
        `Sessão com código "${normalizedCode}" não encontrada.`,
      );
    }

    if (state.session.id !== auth.sessionId) {
      throw new AppError(
        403,
        'FORBIDDEN_SESSION_MISMATCH',
        'Seu token não pertence a esta sessão.',
      );
    }

    this.assertGm(auth, 'Apenas o Mestre pode importar roteiros Markdown.');

    let parsed;
    try {
      parsed = parseCampaignMarkdown(markdown);
    } catch (error) {
      if (error instanceof MarkdownInputError) {
        throw new AppError(400, error.code, error.message);
      }
      throw error;
    }

    const updated = await this.repository.appendCampaignEntities(
      state.session.id,
      {
        scenes: parsed.scenes.map((scene) => ({
          title: scene.title,
          mood: scene.mood,
          audioUrl: scene.audioUrl,
          gmNotes: scene.gmNotes,
        })),
        clocks: parsed.clocks.map((clock) => ({
          title: clock.title,
          segments: clock.segments,
          visibility: clock.visibility,
        })),
      },
    );

    if (!updated) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    return {
      sessionId: state.session.id,
      gmState: projectSessionForRole(updated.state, 'gm'),
      playerState: projectSessionForRole(updated.state, 'player'),
      warnings: parsed.warnings,
    };
  }

  public async exportMarkdown(
    inviteCode: string,
    auth: VerifiedParticipantToken,
    includePrivate: boolean,
  ): Promise<ExportMarkdownOutput> {
    const normalizedCode = normalizeInviteCode(inviteCode);
    const state = await this.repository.getSessionStateByInviteCode(normalizedCode);

    if (!state) {
      throw new AppError(
        404,
        'SESSION_NOT_FOUND',
        `Sessão com código "${normalizedCode}" não encontrada.`,
      );
    }

    if (state.session.id !== auth.sessionId) {
      throw new AppError(
        403,
        'FORBIDDEN_SESSION_MISMATCH',
        'Seu token não pertence a esta sessão.',
      );
    }

    if (includePrivate && auth.role !== 'gm') {
      throw new AppError(
        403,
        'FORBIDDEN_PRIVATE_EXPORT',
        'Apenas o Mestre pode exportar notas privadas e itens ocultos da sessão.',
      );
    }

    const allowPrivate = auth.role === 'gm' && includePrivate;
    const markdown = exportSessionMarkdown(state, {
      includePrivate: allowPrivate,
    });

    return {
      markdown,
      filename: slugifyFilename(state.session.title, allowPrivate),
    };
  }

  public async activateScene(
    auth: VerifiedParticipantToken,
    sceneId: string,
  ): Promise<ActivateSceneOutput> {
    this.assertGm(auth, 'Apenas o Mestre pode ativar cenas.');

    const result = await this.repository.activateScene(
      auth.sessionId,
      sceneId,
      auth.nickname,
    );

    if (!result) {
      throw new AppError(404, 'SCENE_NOT_FOUND', 'Cena não encontrada na sessão.');
    }

    return {
      session: stripSecretFromSession(result.session),
      gmScene: result.scene,
      playerScene: stripGmNotesFromScene(result.scene),
      event: result.event,
    };
  }

  public async setMood(
    auth: VerifiedParticipantToken,
    mood: SceneMood,
  ): Promise<SetMoodOutput> {
    this.assertGm(auth, 'Apenas o Mestre pode alterar o clima da sessão.');

    const result = await this.repository.setMood(auth.sessionId, mood);
    if (!result) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    return {
      currentMood: result.session.currentMood,
      session: stripSecretFromSession(result.session),
    };
  }

  public async createClock(
    auth: VerifiedParticipantToken,
    input: CreateClockServiceInput,
  ): Promise<ClockRecord> {
    this.assertGm(auth, 'Apenas o Mestre pode criar relógios.');

    const clock = await this.repository.createClock(auth.sessionId, {
      title: input.title.trim(),
      segments: input.segments,
      visibility: input.visibility,
    });

    if (!clock) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    return clock;
  }

  public async tickClock(
    auth: VerifiedParticipantToken,
    clockId: string,
    delta: 1 | -1,
  ): Promise<TickClockOutput> {
    this.assertGm(auth, 'Apenas o Mestre pode avançar ou recuar relógios.');

    const result = await this.repository.tickClock(
      auth.sessionId,
      clockId,
      delta,
      auth.nickname,
    );

    if (!result) {
      throw new AppError(404, 'CLOCK_NOT_FOUND', 'Relógio não encontrado na sessão.');
    }

    return result;
  }

  public async toggleClockVisibility(
    auth: VerifiedParticipantToken,
    clockId: string,
  ): Promise<ToggleClockVisibilityOutput> {
    this.assertGm(
      auth,
      'Apenas o Mestre pode alternar a visibilidade de um relógio.',
    );

    const result = await this.repository.toggleClockVisibility(
      auth.sessionId,
      clockId,
    );

    if (!result) {
      throw new AppError(404, 'CLOCK_NOT_FOUND', 'Relógio não encontrado na sessão.');
    }

    return {
      clock: result.clock,
      previousVisibility: result.previousVisibility,
      gmState: projectSessionForRole(result.state, 'gm'),
      playerState: projectSessionForRole(result.state, 'player'),
    };
  }

  public async deleteClock(
    auth: VerifiedParticipantToken,
    clockId: string,
  ): Promise<ClockRecord> {
    this.assertGm(auth, 'Apenas o Mestre pode remover relógios.');

    const result = await this.repository.deleteClock(auth.sessionId, clockId);
    if (!result) {
      throw new AppError(404, 'CLOCK_NOT_FOUND', 'Relógio não encontrado na sessão.');
    }

    return result.deletedClock;
  }

  public async rollDice(
    auth: VerifiedParticipantToken,
    input: DiceRollServiceInput,
  ): Promise<DiceRollServiceOutput> {
    const isSecret = input.secret === true;
    if (isSecret && auth.role !== 'gm') {
      throw new AppError(
        403,
        'FORBIDDEN_SECRET_ROLL',
        'Apenas o Mestre pode realizar rolagens secretas.',
      );
    }

    let roll: NarrativeRollResult | StandardDiceRollResult;
    try {
      if (input.mode === 'narrative') {
        roll = rollNarrativePool(
          {
            poolSize: input.poolSize,
            position: input.position,
            effect: input.effect,
          },
          this.rng,
        );
      } else {
        roll = rollStandardDice(input.expression, this.rng);
      }
    } catch (error) {
      if (error instanceof DiceEngineError) {
        throw new AppError(400, error.code, error.message);
      }
      throw error;
    }

    const label = input.label?.trim();
    const payload: Record<string, unknown> = {
      mode: input.mode,
      ...roll,
      ...(label ? { label } : {}),
      secret: isSecret,
    };

    const event = await this.repository.addEvent(auth.sessionId, {
      actorName: auth.nickname,
      type: 'dice_roll',
      payload,
      visibility: isSecret ? 'gm_only' : 'public',
    });

    if (!event) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    return {
      mode: input.mode,
      roll,
      event,
      secret: isSecret,
    };
  }

  public async addNote(
    auth: VerifiedParticipantToken,
    input: AddNoteServiceInput,
  ): Promise<SessionEventRecord> {
    const visibility: EventVisibility = input.visibility ?? 'public';
    if (visibility === 'gm_only' && auth.role !== 'gm') {
      throw new AppError(
        403,
        'FORBIDDEN_GM_NOTE',
        'Apenas o Mestre pode adicionar notas privadas (gm_only).',
      );
    }

    const event = await this.repository.addEvent(auth.sessionId, {
      actorName: auth.nickname,
      type: 'system_note',
      payload: {
        message: input.text.trim(),
      },
      visibility,
    });

    if (!event) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
    }

    return event;
  }

  public async setParticipantOnline(
    sessionId: string,
    participantId: string,
    isOnline: boolean,
  ): Promise<ParticipantRecord[]> {
    await this.repository.setParticipantOnline(sessionId, participantId, isOnline);
    return this.repository.listParticipants(sessionId);
  }
}
