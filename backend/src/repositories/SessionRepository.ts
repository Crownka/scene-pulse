import type {
  ClockRecord,
  ClockSegments,
  ClockVisibility,
  EventVisibility,
  ParticipantRecord,
  ParticipantRole,
  SceneMood,
  SceneRecord,
  SessionEventPayload,
  SessionEventRecord,
  SessionEventType,
  SessionRecord,
  SessionState,
} from '../domain/session/types.js';

export type StorageMode = 'postgres' | 'memory';

export interface InitialSceneInput {
  title: string;
  mood: SceneMood;
  audioUrl: string | null;
  gmNotes: string;
}

export interface InitialClockInput {
  title: string;
  segments: ClockSegments;
  visibility: ClockVisibility;
}

export interface CreateSessionRepoInput {
  inviteCode: string;
  title: string;
  systemName: string;
  gmSecretHash: string;
  gmNickname: string;
  initialScenes: readonly InitialSceneInput[];
  initialClocks: readonly InitialClockInput[];
}

export interface CreateSessionRepoResult {
  state: SessionState;
  gmParticipant: ParticipantRecord;
}

export interface AddParticipantRepoInput {
  sessionId: string;
  nickname: string;
  role: ParticipantRole;
  isOnline?: boolean;
}

export interface AppendCampaignEntitiesInput {
  scenes: readonly InitialSceneInput[];
  clocks: readonly InitialClockInput[];
}

export interface AppendCampaignEntitiesResult {
  addedScenes: SceneRecord[];
  addedClocks: ClockRecord[];
  state: SessionState;
}

export interface ActivateSceneResult {
  session: SessionRecord;
  scene: SceneRecord;
  event: SessionEventRecord;
}

export interface SetMoodResult {
  session: SessionRecord;
}

export interface CreateClockInput {
  title: string;
  segments: ClockSegments;
  visibility: ClockVisibility;
}

export interface TickClockResult {
  clock: ClockRecord;
  previousFilled: number;
  event: SessionEventRecord;
}

export interface ToggleClockVisibilityResult {
  clock: ClockRecord;
  previousVisibility: ClockVisibility;
  state: SessionState;
}

export interface DeleteClockResult {
  deletedClock: ClockRecord;
}

export interface AddEventInput {
  actorName: string;
  type: SessionEventType;
  payload: SessionEventPayload;
  visibility: EventVisibility;
}

export interface SessionRepository {
  readonly storageMode: StorageMode;

  createSession(input: CreateSessionRepoInput): Promise<CreateSessionRepoResult>;
  getSessionStateById(sessionId: string): Promise<SessionState | null>;
  getSessionStateByInviteCode(inviteCode: string): Promise<SessionState | null>;
  inviteCodeExists(inviteCode: string): Promise<boolean>;

  findParticipantById(
    sessionId: string,
    participantId: string,
  ): Promise<ParticipantRecord | null>;
  addParticipant(input: AddParticipantRepoInput): Promise<ParticipantRecord | null>;
  setParticipantOnline(
    sessionId: string,
    participantId: string,
    isOnline: boolean,
  ): Promise<ParticipantRecord | null>;
  listParticipants(sessionId: string): Promise<ParticipantRecord[]>;

  appendCampaignEntities(
    sessionId: string,
    input: AppendCampaignEntitiesInput,
  ): Promise<AppendCampaignEntitiesResult | null>;

  activateScene(
    sessionId: string,
    sceneId: string,
    actorName: string,
  ): Promise<ActivateSceneResult | null>;
  setMood(sessionId: string, mood: SceneMood): Promise<SetMoodResult | null>;

  createClock(
    sessionId: string,
    input: CreateClockInput,
  ): Promise<ClockRecord | null>;
  tickClock(
    sessionId: string,
    clockId: string,
    delta: 1 | -1,
    actorName: string,
  ): Promise<TickClockResult | null>;
  toggleClockVisibility(
    sessionId: string,
    clockId: string,
  ): Promise<ToggleClockVisibilityResult | null>;
  deleteClock(
    sessionId: string,
    clockId: string,
  ): Promise<DeleteClockResult | null>;

  addEvent(
    sessionId: string,
    input: AddEventInput,
  ): Promise<SessionEventRecord | null>;
}
