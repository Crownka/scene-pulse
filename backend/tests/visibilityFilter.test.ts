import { describe, expect, it } from 'vitest';
import type { SessionState } from '../src/domain/session/types.js';
import { projectSessionForRole } from '../src/domain/session/visibilityFilter.js';

function createSessionStateFixture(): SessionState {
  return {
    session: {
      id: 'session-1',
      inviteCode: 'XYZ789',
      title: 'Operação Corte de Sinal',
      systemName: 'Forged in the Dark',
      activeSceneId: 'scene-1',
      currentMood: 'alert',
      gmSecretHash: 'hash_ultra_secreto_gm_999',
      createdAt: new Date('2026-12-30T19:00:00.000Z'),
      updatedAt: new Date('2026-12-30T19:45:00.000Z'),
    },
    participants: [
      {
        id: 'p-1',
        sessionId: 'session-1',
        nickname: 'Mestre',
        role: 'gm',
        isOnline: true,
        lastSeenAt: new Date('2026-12-30T19:44:00.000Z'),
      },
      {
        id: 'p-2',
        sessionId: 'session-1',
        nickname: 'Vex',
        role: 'player',
        isOnline: true,
        lastSeenAt: new Date('2026-12-30T19:44:30.000Z'),
      },
    ],
    scenes: [
      {
        id: 'scene-1',
        sessionId: 'session-1',
        title: 'Corredor de Servidores',
        mood: 'alert',
        audioUrl: 'https://cdn.scenepulse.example/audio/alarm.mp3',
        gmNotes: 'NOTA_PRIVADA_1: A porta norte está trancada por biometria.',
        sortOrder: 0,
      },
      {
        id: 'scene-2',
        sessionId: 'session-1',
        title: 'Telhado',
        mood: 'escape',
        audioUrl: null,
        gmNotes: '',
        sortOrder: 1,
      },
    ],
    clocks: [
      {
        id: 'clock-1',
        sessionId: 'session-1',
        title: 'Alarme Corporativo',
        segments: 6,
        filled: 3,
        visibility: 'public',
        createdAt: new Date('2026-12-30T19:05:00.000Z'),
      },
      {
        id: 'clock-2',
        sessionId: 'session-1',
        title: 'RELOGIO_SECRETO_EMBOSCADA',
        segments: 8,
        filled: 5,
        visibility: 'hidden',
        createdAt: new Date('2026-12-30T19:06:00.000Z'),
      },
    ],
    events: [
      {
        id: 'event-1',
        sessionId: 'session-1',
        actorName: 'Vex',
        type: 'dice_roll',
        payload: { dice: [4, 6], outcome: 'full_success' },
        visibility: 'public',
        createdAt: new Date('2026-12-30T19:15:00.000Z'),
      },
      {
        id: 'event-2',
        sessionId: 'session-1',
        actorName: 'Mestre',
        type: 'system_note',
        payload: { message: 'EVENTO_SECRETO_DO_MESTRE', nested: { secret: true } },
        visibility: 'gm_only',
        createdAt: new Date('2026-12-30T19:20:00.000Z'),
      },
    ],
  };
}

describe('projectSessionForRole (Fog of Information)', () => {
  it('completely removes hidden clocks, gmNotes keys, gm_only events, and gmSecretHash for player role', () => {
    const state = createSessionStateFixture();
    const playerView = projectSessionForRole(state, 'player');

    // Session must not contain gmSecretHash key at all
    expect('gmSecretHash' in playerView.session).toBe(false);
    expect(Object.keys(playerView.session)).not.toContain('gmSecretHash');
    expect(playerView.session.title).toBe('Operação Corte de Sinal');
    expect(playerView.session.inviteCode).toBe('XYZ789');

    // Scenes must have NO gmNotes property (even when originally empty string)
    expect(playerView.scenes).toHaveLength(2);
    for (const scene of playerView.scenes) {
      expect('gmNotes' in scene).toBe(false);
      expect(Object.keys(scene)).not.toContain('gmNotes');
    }

    // Only public clocks remain
    expect(playerView.clocks).toHaveLength(1);
    expect(playerView.clocks[0]?.id).toBe('clock-1');
    expect(playerView.clocks[0]?.visibility).toBe('public');

    // Only public events remain
    expect(playerView.events).toHaveLength(1);
    expect(playerView.events[0]?.id).toBe('event-1');
    expect(playerView.events[0]?.visibility).toBe('public');

    // Final serialized payload guarantee: zero private data or private keys anywhere
    const serialized = JSON.stringify(playerView);
    expect(serialized).not.toContain('gmSecretHash');
    expect(serialized).not.toContain('hash_ultra_secreto_gm_999');
    expect(serialized).not.toContain('gmNotes');
    expect(serialized).not.toContain('NOTA_PRIVADA_1');
    expect(serialized).not.toContain('RELOGIO_SECRETO_EMBOSCADA');
    expect(serialized).not.toContain('EVENTO_SECRETO_DO_MESTRE');
  });

  it('retains all GM scenes, hidden clocks, and gm_only events for gm role while still stripping gmSecretHash', () => {
    const state = createSessionStateFixture();
    const gmView = projectSessionForRole(state, 'gm');

    expect('gmSecretHash' in gmView.session).toBe(false);
    expect(Object.keys(gmView.session)).not.toContain('gmSecretHash');

    expect(gmView.scenes).toHaveLength(2);
    expect(gmView.scenes[0]?.gmNotes).toBe(
      'NOTA_PRIVADA_1: A porta norte está trancada por biometria.',
    );

    expect(gmView.clocks).toHaveLength(2);
    expect(gmView.clocks.some((c) => c.visibility === 'hidden')).toBe(true);

    expect(gmView.events).toHaveLength(2);
    expect(gmView.events.some((e) => e.visibility === 'gm_only')).toBe(true);

    const serialized = JSON.stringify(gmView);
    expect(serialized).not.toContain('gmSecretHash');
    expect(serialized).not.toContain('hash_ultra_secreto_gm_999');
  });

  it('is pure and does not mutate or share mutable references with input state', () => {
    const state = createSessionStateFixture();
    const gmView = projectSessionForRole(state, 'gm');
    const playerView = projectSessionForRole(state, 'player');

    gmView.session.title = 'Mutado';
    gmView.scenes[0]!.gmNotes = 'Alterado';
    gmView.clocks[0]!.filled = 6;
    (gmView.events[1]!.payload as { message: string }).message = 'Alterado';
    (playerView.events[0]!.payload as { outcome: string }).outcome = 'failure';

    expect(state.session.title).toBe('Operação Corte de Sinal');
    expect(state.session.gmSecretHash).toBe('hash_ultra_secreto_gm_999');
    expect(state.scenes[0]?.gmNotes).toBe(
      'NOTA_PRIVADA_1: A porta norte está trancada por biometria.',
    );
    expect(state.clocks[0]?.filled).toBe(3);
    expect(state.events[0]?.payload).toEqual({ dice: [4, 6], outcome: 'full_success' });
    expect(state.events[1]?.payload).toEqual({
      message: 'EVENTO_SECRETO_DO_MESTRE',
      nested: { secret: true },
    });
  });
});
