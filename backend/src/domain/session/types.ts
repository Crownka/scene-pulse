export const SCENE_MOODS = ['prep', 'infiltration', 'alert', 'escape'] as const;
export type SceneMood = (typeof SCENE_MOODS)[number];

export const PARTICIPANT_ROLES = ['gm', 'player'] as const;
export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

export const CLOCK_SEGMENTS = [4, 6, 8] as const;
export type ClockSegments = (typeof CLOCK_SEGMENTS)[number];

export const CLOCK_VISIBILITIES = ['public', 'hidden'] as const;
export type ClockVisibility = (typeof CLOCK_VISIBILITIES)[number];

export const SESSION_EVENT_TYPES = [
  'dice_roll',
  'clock_updated',
  'scene_changed',
  'system_note',
] as const;
export type SessionEventType = (typeof SESSION_EVENT_TYPES)[number];

export const EVENT_VISIBILITIES = ['public', 'gm_only'] as const;
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];

export interface SessionRecord {
  id: string;
  inviteCode: string;
  title: string;
  systemName: string;
  activeSceneId: string | null;
  currentMood: SceneMood;
  gmSecretHash: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export type SafeSessionRecord = Omit<SessionRecord, 'gmSecretHash'>;

export interface ParticipantRecord {
  id: string;
  sessionId: string;
  nickname: string;
  role: ParticipantRole;
  isOnline: boolean;
  lastSeenAt: Date | string;
}

export interface SceneRecord {
  id: string;
  sessionId: string;
  title: string;
  mood: SceneMood;
  audioUrl: string | null;
  gmNotes: string;
  sortOrder: number;
}

export type PlayerSceneRecord = Omit<SceneRecord, 'gmNotes'>;

export interface ClockRecord {
  id: string;
  sessionId: string;
  title: string;
  segments: ClockSegments;
  filled: number;
  visibility: ClockVisibility;
  createdAt: Date | string;
}

export type PlayerClockRecord = Omit<ClockRecord, 'visibility'> & {
  visibility: 'public';
};

export type SessionEventPayload = Record<string, unknown>;

export interface SessionEventRecord {
  id: string;
  sessionId: string;
  actorName: string;
  type: SessionEventType;
  payload: SessionEventPayload;
  visibility: EventVisibility;
  createdAt: Date | string;
}

export type PlayerSessionEventRecord = Omit<SessionEventRecord, 'visibility'> & {
  visibility: 'public';
};

export interface SessionState {
  session: SessionRecord;
  participants: readonly ParticipantRecord[];
  scenes: readonly SceneRecord[];
  clocks: readonly ClockRecord[];
  events: readonly SessionEventRecord[];
}

export interface GmSessionProjection {
  session: SafeSessionRecord;
  participants: ParticipantRecord[];
  scenes: SceneRecord[];
  clocks: ClockRecord[];
  events: SessionEventRecord[];
}

export interface PlayerSessionProjection {
  session: SafeSessionRecord;
  participants: ParticipantRecord[];
  scenes: PlayerSceneRecord[];
  clocks: PlayerClockRecord[];
  events: PlayerSessionEventRecord[];
}

export type ProjectedSessionState = GmSessionProjection | PlayerSessionProjection;
