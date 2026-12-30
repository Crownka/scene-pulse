export type SceneMood = 'prep' | 'infiltration' | 'alert' | 'escape';
export type ParticipantRole = 'gm' | 'player';
export type ClockSegments = 4 | 6 | 8;
export type ClockVisibility = 'public' | 'hidden';
export type SessionEventType =
  | 'dice_roll'
  | 'clock_updated'
  | 'scene_changed'
  | 'system_note';
export type EventVisibility = 'public' | 'gm_only';

export type NarrativePosition = 'controlled' | 'risky' | 'desperate';
export type NarrativeEffect = 'limited' | 'standard' | 'great';
export type NarrativeOutcome =
  | 'critical'
  | 'full_success'
  | 'partial_success'
  | 'failure';

export interface MarkdownWarning {
  line: number;
  section: 'frontmatter' | 'scenes' | 'clocks' | 'document';
  code: string;
  message: string;
  raw?: string;
}

export interface SessionInfo {
  id: string;
  inviteCode: string;
  title: string;
  systemName: string;
  activeSceneId: string | null;
  currentMood: SceneMood;
  createdAt: string;
  updatedAt: string;
}

export interface Participant {
  id: string;
  sessionId: string;
  nickname: string;
  role: ParticipantRole;
  isOnline: boolean;
  lastSeenAt: string;
}

export interface Scene {
  id: string;
  sessionId: string;
  title: string;
  mood: SceneMood;
  audioUrl: string | null;
  gmNotes?: string;
  sortOrder: number;
}

export interface Clock {
  id: string;
  sessionId: string;
  title: string;
  segments: ClockSegments;
  filled: number;
  visibility: ClockVisibility;
  createdAt: string;
}

export interface SessionEvent {
  id: string;
  sessionId: string;
  actorName: string;
  type: SessionEventType;
  payload: Record<string, unknown>;
  visibility: EventVisibility;
  createdAt: string;
}

export interface SessionSnapshot {
  session: SessionInfo;
  participants: Participant[];
  scenes: Scene[];
  clocks: Clock[];
  events: SessionEvent[];
}

export interface StoredSessionAuth {
  token: string;
  role: ParticipantRole;
  nickname: string;
  inviteCode: string;
  gmSecret?: string;
}

export interface CreateSessionResponse {
  session: SessionInfo;
  gmSecret: string;
  token: string;
  warnings: MarkdownWarning[];
  participant: Participant;
  state: SessionSnapshot;
}

export interface CreateDemoSessionResponse {
  session: SessionInfo;
  gmSecret: string;
  gmToken: string;
  playerInviteCode: string;
  state: SessionSnapshot;
  warnings: MarkdownWarning[];
}

export interface JoinSessionResponse {
  token: string;
  participant: Participant;
  state: SessionSnapshot;
}

export interface ImportMarkdownResponse {
  state: SessionSnapshot;
  warnings: MarkdownWarning[];
}

export type SocketAck<T extends Record<string, unknown> = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: string; message: string } };
