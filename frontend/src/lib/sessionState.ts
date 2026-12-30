import type {
  Clock,
  Participant,
  ParticipantRole,
  Scene,
  SceneMood,
  SessionEvent,
  SessionSnapshot,
} from './types';

export function isSafeHttpUrl(rawUrl: string | null | undefined): rawUrl is string {
  if (!rawUrl || rawUrl.trim().length === 0) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function appendUniqueEvent(
  events: readonly SessionEvent[],
  incoming: SessionEvent,
): SessionEvent[] {
  if (events.some((evt) => evt.id === incoming.id)) {
    return [...events];
  }
  return [...events, incoming];
}

export function upsertClock(
  clocks: readonly Clock[],
  incoming: Clock,
): Clock[] {
  const exists = clocks.some((clock) => clock.id === incoming.id);
  if (exists) {
    return clocks.map((clock) => (clock.id === incoming.id ? incoming : clock));
  }
  return [...clocks, incoming];
}

export function applyParticipantsUpdated(
  state: SessionSnapshot,
  participants: Participant[],
): SessionSnapshot {
  return {
    ...state,
    participants,
  };
}

export function applySceneActivated(
  state: SessionSnapshot,
  payload: {
    activeSceneId: string | null;
    currentMood: SceneMood;
    scene: Scene;
    event: SessionEvent;
  },
): SessionSnapshot {
  const sceneExists = state.scenes.some((s) => s.id === payload.scene.id);
  const scenes = sceneExists
    ? state.scenes.map((s) => (s.id === payload.scene.id ? payload.scene : s))
    : [...state.scenes, payload.scene].sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    ...state,
    session: {
      ...state.session,
      activeSceneId: payload.activeSceneId,
      currentMood: payload.currentMood,
    },
    scenes,
    events: appendUniqueEvent(state.events, payload.event),
  };
}

export function applyMoodUpdated(
  state: SessionSnapshot,
  currentMood: SceneMood,
): SessionSnapshot {
  return {
    ...state,
    session: {
      ...state.session,
      currentMood,
    },
  };
}

export function applyClockCreated(
  state: SessionSnapshot,
  clock: Clock,
): SessionSnapshot {
  return {
    ...state,
    clocks: upsertClock(state.clocks, clock),
  };
}

export function applyClockUpdated(
  state: SessionSnapshot,
  payload: {
    clock: Clock;
    event: SessionEvent;
  },
): SessionSnapshot {
  return {
    ...state,
    clocks: upsertClock(state.clocks, payload.clock),
    events: appendUniqueEvent(state.events, payload.event),
  };
}

export function applyClockDeleted(
  state: SessionSnapshot,
  clockId: string,
): SessionSnapshot {
  return {
    ...state,
    clocks: state.clocks.filter((clock) => clock.id !== clockId),
  };
}

export function applyEventCreated(
  state: SessionSnapshot,
  event: SessionEvent,
): SessionSnapshot {
  return {
    ...state,
    events: appendUniqueEvent(state.events, event),
  };
}

export function formatEventClockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatRoleBadgeLabel(
  role: ParticipantRole,
  nickname: string,
): string {
  const trimmed = nickname.trim();
  if (role === 'gm') {
    if (trimmed.length === 0 || trimmed.toLowerCase() === 'mestre') {
      return 'Mestre';
    }
    return `Mestre · ${trimmed}`;
  }
  return trimmed.length > 0 ? `Jogador · ${trimmed}` : 'Jogador';
}
