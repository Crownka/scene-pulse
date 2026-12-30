import type {
  ClockRecord,
  GmSessionProjection,
  ParticipantRecord,
  ParticipantRole,
  PlayerClockRecord,
  PlayerSceneRecord,
  PlayerSessionEventRecord,
  PlayerSessionProjection,
  ProjectedSessionState,
  SafeSessionRecord,
  SceneRecord,
  SessionEventRecord,
  SessionState,
} from './types.js';

function cloneTimestamp(value: Date | string): Date | string {
  return value instanceof Date ? new Date(value.getTime()) : value;
}

function stripSessionSecret(session: SessionState['session']): SafeSessionRecord {
  const { gmSecretHash: _gmSecretHash, ...publicFields } = session;
  return {
    ...publicFields,
    createdAt: cloneTimestamp(publicFields.createdAt),
    updatedAt: cloneTimestamp(publicFields.updatedAt),
  };
}

function cloneParticipant(participant: ParticipantRecord): ParticipantRecord {
  return {
    ...participant,
    lastSeenAt: cloneTimestamp(participant.lastSeenAt),
  };
}

function cloneGmScene(scene: SceneRecord): SceneRecord {
  return { ...scene };
}

function toPlayerScene(scene: SceneRecord): PlayerSceneRecord {
  const { gmNotes: _gmNotes, ...publicFields } = scene;
  return { ...publicFields };
}

function cloneGmClock(clock: ClockRecord): ClockRecord {
  return {
    ...clock,
    createdAt: cloneTimestamp(clock.createdAt),
  };
}

function toPlayerClock(clock: ClockRecord): PlayerClockRecord {
  return {
    ...clock,
    visibility: 'public',
    createdAt: cloneTimestamp(clock.createdAt),
  };
}

function cloneGmEvent(event: SessionEventRecord): SessionEventRecord {
  return {
    ...event,
    payload: structuredClone(event.payload),
    createdAt: cloneTimestamp(event.createdAt),
  };
}

function toPlayerEvent(event: SessionEventRecord): PlayerSessionEventRecord {
  return {
    ...event,
    visibility: 'public',
    payload: structuredClone(event.payload),
    createdAt: cloneTimestamp(event.createdAt),
  };
}

export function projectSessionForRole(
  state: SessionState,
  role: 'gm',
): GmSessionProjection;
export function projectSessionForRole(
  state: SessionState,
  role: 'player',
): PlayerSessionProjection;
export function projectSessionForRole(
  state: SessionState,
  role: ParticipantRole,
): ProjectedSessionState;
export function projectSessionForRole(
  state: SessionState,
  role: ParticipantRole,
): ProjectedSessionState {
  const safeSession = stripSessionSecret(state.session);
  const participants = state.participants.map(cloneParticipant);

  if (role === 'gm') {
    return {
      session: safeSession,
      participants,
      scenes: state.scenes.map(cloneGmScene),
      clocks: state.clocks.map(cloneGmClock),
      events: state.events.map(cloneGmEvent),
    };
  }

  return {
    session: safeSession,
    participants,
    scenes: state.scenes.map(toPlayerScene),
    clocks: state.clocks
      .filter((clock) => clock.visibility === 'public')
      .map(toPlayerClock),
    events: state.events
      .filter((event) => event.visibility === 'public')
      .map(toPlayerEvent),
  };
}
