import { describe, expect, it } from 'vitest';
import {
  applyClockCreated,
  applyClockDeleted,
  applyClockUpdated,
  applyEventCreated,
  applyMoodUpdated,
  applyParticipantsUpdated,
  applySceneActivated,
  formatRoleBadgeLabel,
  isSafeHttpUrl,
} from '../src/lib/sessionState';
import type { SessionSnapshot } from '../src/lib/types';

function createSnapshot(): SessionSnapshot {
  return {
    session: {
      id: 'sess-1',
      inviteCode: 'K7P4M9',
      title: 'Operação Corte de Sinal',
      systemName: 'Forged in the Dark',
      activeSceneId: 'scene-1',
      currentMood: 'prep',
      createdAt: '2026-12-30T20:00:00.000Z',
      updatedAt: '2026-12-30T20:00:00.000Z',
    },
    participants: [
      {
        id: 'p-gm',
        sessionId: 'sess-1',
        nickname: 'Mestre',
        role: 'gm',
        isOnline: true,
        lastSeenAt: '2026-12-30T20:01:00.000Z',
      },
    ],
    scenes: [
      {
        id: 'scene-1',
        sessionId: 'sess-1',
        title: 'Galpão 14',
        mood: 'prep',
        audioUrl: null,
        sortOrder: 0,
      },
      {
        id: 'scene-2',
        sessionId: 'sess-1',
        title: 'Corredor de Servidores',
        mood: 'alert',
        audioUrl: 'https://cdn.example.com/alarm.mp3',
        sortOrder: 1,
      },
    ],
    clocks: [],
    events: [],
  };
}

describe('sessionState client reducers and URL safety', () => {
  it('updates mood, scenes, clocks, participants, and deduplicates events by id', () => {
    let state = createSnapshot();

    state = applyMoodUpdated(state, 'infiltration');
    expect(state.session.currentMood).toBe('infiltration');

    state = applyParticipantsUpdated(state, [
      ...state.participants,
      {
        id: 'p-1',
        sessionId: 'sess-1',
        nickname: 'Nadia',
        role: 'player',
        isOnline: true,
        lastSeenAt: '2026-12-30T20:02:00.000Z',
      },
    ]);
    expect(state.participants).toHaveLength(2);

    const sceneEvent = {
      id: 'evt-scene',
      sessionId: 'sess-1',
      actorName: 'Mestre',
      type: 'scene_changed' as const,
      payload: { sceneTitle: 'Corredor de Servidores', mood: 'alert' },
      visibility: 'public' as const,
      createdAt: '2026-12-30T20:03:00.000Z',
    };

    state = applySceneActivated(state, {
      activeSceneId: 'scene-2',
      currentMood: 'alert',
      scene: state.scenes[1]!,
      event: sceneEvent,
    });
    // Receiving the same event via event:created must not duplicate it
    state = applyEventCreated(state, sceneEvent);

    expect(state.session.activeSceneId).toBe('scene-2');
    expect(state.session.currentMood).toBe('alert');
    expect(state.events).toHaveLength(1);

    const clock = {
      id: 'clk-1',
      sessionId: 'sess-1',
      title: 'Alarme',
      segments: 6 as const,
      filled: 0,
      visibility: 'public' as const,
      createdAt: '2026-12-30T20:04:00.000Z',
    };

    state = applyClockCreated(state, clock);
    state = applyClockCreated(state, clock); // idempotent upsert
    expect(state.clocks).toHaveLength(1);

    const clockEvt = {
      id: 'evt-clk',
      sessionId: 'sess-1',
      actorName: 'Mestre',
      type: 'clock_updated' as const,
      payload: { clockTitle: 'Alarme', previousFilled: 0, filled: 1, segments: 6 },
      visibility: 'public' as const,
      createdAt: '2026-12-30T20:05:00.000Z',
    };

    state = applyClockUpdated(state, {
      clock: { ...clock, filled: 1 },
      event: clockEvt,
    });
    state = applyEventCreated(state, clockEvt);

    expect(state.clocks[0]?.filled).toBe(1);
    expect(state.events).toHaveLength(2);

    state = applyClockDeleted(state, 'clk-1');
    expect(state.clocks).toHaveLength(0);
  });

  it('allows only http:// and https:// URLs for scene audio shortcuts and formats role badges cleanly', () => {
    expect(isSafeHttpUrl('https://cdn.example.com/rain.mp3')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:8080/track.ogg')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeHttpUrl(null)).toBe(false);
    expect(isSafeHttpUrl('')).toBe(false);

    // Role badge avoids redundant "Mestre · Mestre"
    expect(formatRoleBadgeLabel('gm', 'Mestre')).toBe('Mestre');
    expect(formatRoleBadgeLabel('gm', '  mestre  ')).toBe('Mestre');
    expect(formatRoleBadgeLabel('gm', 'MESTRE')).toBe('Mestre');
    expect(formatRoleBadgeLabel('gm', 'Kael')).toBe('Mestre · Kael');
    expect(formatRoleBadgeLabel('player', 'Nadia')).toBe('Jogador · Nadia');
  });
});
