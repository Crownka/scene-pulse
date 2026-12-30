import { describe, expect, it } from 'vitest';
import { exportSessionMarkdown } from '../src/domain/markdown/exportSessionMarkdown.js';
import type { SessionState } from '../src/domain/session/types.js';

function createFixtureSnapshot(): SessionState {
  return {
    session: {
      id: 'sess-1',
      inviteCode: 'PULS01',
      title: 'Operação Corte de Sinal',
      systemName: 'Forged in the Dark',
      activeSceneId: 'scene-2',
      currentMood: 'infiltration',
      gmSecretHash: '$argon2id$SUPER_SECRET_HASH_DO_NOT_LEAK',
      createdAt: new Date('2026-12-30T20:00:00.000Z'),
      updatedAt: new Date('2026-12-30T21:15:00.000Z'),
    },
    participants: [
      {
        id: 'part-gm',
        sessionId: 'sess-1',
        nickname: 'Mestre Kael',
        role: 'gm',
        isOnline: true,
        lastSeenAt: new Date('2026-12-30T21:14:00.000Z'),
      },
      {
        id: 'part-p1',
        sessionId: 'sess-1',
        nickname: 'Nadia',
        role: 'player',
        isOnline: true,
        lastSeenAt: new Date('2026-12-30T21:14:30.000Z'),
      },
    ],
    scenes: [
      // Intentionally unsorted by sortOrder to verify sorting
      {
        id: 'scene-2',
        sessionId: 'sess-1',
        title: 'Sala de Relés do 5º Andar',
        mood: 'infiltration',
        audioUrl: 'https://cdn.scenepulse.example/audio/server-hum.mp3',
        gmNotes: 'SEGREDO_CENA_2: O terminal aciona log silencioso.',
        sortOrder: 1,
      },
      {
        id: 'scene-1',
        sessionId: 'sess-1',
        title: 'Galpão 14 — Briefing',
        mood: 'prep',
        audioUrl: 'javascript:alert(1)',
        gmNotes: 'SEGREDO_CENA_1: Mara Lin usa escuta oculta.',
        sortOrder: 0,
      },
    ],
    clocks: [
      {
        id: 'clk-public',
        sessionId: 'sess-1',
        title: 'Derrubar o Transmissor Principal',
        segments: 6,
        filled: 4,
        visibility: 'public',
        createdAt: new Date('2026-12-30T20:05:00.000Z'),
      },
      {
        id: 'clk-hidden',
        sessionId: 'sess-1',
        title: 'SEGREDO_RELOGIO: Traição do Informante',
        segments: 4,
        filled: 3,
        visibility: 'hidden',
        createdAt: new Date('2026-12-30T20:06:00.000Z'),
      },
    ],
    events: [
      // Intentionally out of chronological order
      {
        id: 'evt-3',
        sessionId: 'sess-1',
        actorName: 'Mestre Kael',
        type: 'system_note',
        payload: { message: 'SEGREDO_EVENTO_GM: Franco-atirador posicionado no terraço.' },
        visibility: 'gm_only',
        createdAt: new Date('2026-12-30T20:30:00.000Z'),
      },
      {
        id: 'evt-1',
        sessionId: 'sess-1',
        actorName: 'Mestre Kael',
        type: 'scene_changed',
        payload: { sceneTitle: 'Sala de Relés do 5º Andar', mood: 'infiltration' },
        visibility: 'public',
        createdAt: new Date('2026-12-30T20:10:00.000Z'),
      },
      {
        id: 'evt-2',
        sessionId: 'sess-1',
        actorName: 'Nadia',
        type: 'dice_roll',
        payload: {
          poolSize: 3,
          position: 'risky',
          effect: 'standard',
          dice: [2, 5, 6],
          selectedDie: 6,
          outcome: 'full_success',
          disadvantage: false,
        },
        visibility: 'public',
        createdAt: new Date('2026-12-30T20:20:00.000Z'),
      },
      {
        id: 'evt-4',
        sessionId: 'sess-1',
        actorName: 'Mestre Kael',
        type: 'clock_updated',
        payload: {
          clockTitle: 'Derrubar o Transmissor Principal',
          previousFilled: 2,
          filled: 4,
          segments: 6,
        },
        visibility: 'public',
        createdAt: new Date('2026-12-30T20:35:00.000Z'),
      },
      {
        id: 'evt-5',
        sessionId: 'sess-1',
        actorName: 'Nadia',
        type: 'dice_roll',
        payload: {
          expression: '2d20+3',
          rolls: [14, 7],
          total: 24,
        },
        visibility: 'public',
        createdAt: new Date('2026-12-30T20:40:00.000Z'),
      },
    ],
  };
}

describe('exportSessionMarkdown', () => {
  it('exports full Obsidian-ready Markdown including hidden clocks, GM notes, and gm_only events when includePrivate is true', () => {
    const snapshot = createFixtureSnapshot();
    const md = exportSessionMarkdown(snapshot, {
      includePrivate: true,
      exportedAt: new Date('2026-12-30T22:00:00.000Z'),
    });

    expect(md).toContain('---');
    expect(md).toContain('title: "Operação Corte de Sinal"');
    expect(md).toContain('visibility: "gm_full"');
    expect(md).toContain('exported_at: "2026-12-30T22:00:00.000Z"');
    expect(md).toContain('# Operação Corte de Sinal');
    expect(md).toContain('**[4/6]**');
    expect(md).toContain('`●●●●○○`');
    expect(md).toContain('**[3/4]**');
    expect(md).toContain('SEGREDO_RELOGIO: Traição do Informante');
    expect(md).toContain('_(oculto)_');

    // Scenes ordered by sortOrder within the "## Cenas" section
    const scenesSection = md.slice(md.indexOf('## Cenas'), md.indexOf('## Linha do Tempo'));
    const idxScene1 = scenesSection.indexOf('Galpão 14 — Briefing');
    const idxScene2 = scenesSection.indexOf('Sala de Relés do 5º Andar');
    expect(idxScene1).toBeGreaterThan(-1);
    expect(idxScene2).toBeGreaterThan(idxScene1);
    expect(md).toContain('**(Cena Ativa)**');
    expect(md).toContain('[Áudio](https://cdn.scenepulse.example/audio/server-hum.mp3)');
    expect(md).not.toContain('javascript:alert(1)');

    // Private GM notes included
    expect(md).toContain('> [!note] Notas do Mestre');
    expect(md).toContain('SEGREDO_CENA_1: Mara Lin usa escuta oculta.');
    expect(md).toContain('SEGREDO_CENA_2: O terminal aciona log silencioso.');

    // Chronological events including gm_only
    const idxEvt1 = md.indexOf('Mudou a cena ativa');
    const idxEvt2 = md.indexOf('Rolou 3d6');
    const idxEvt3 = md.indexOf('SEGREDO_EVENTO_GM');
    const idxEvt4 = md.indexOf('`[2/6]` → `[4/6]`');
    expect(idxEvt1).toBeGreaterThan(-1);
    expect(idxEvt2).toBeGreaterThan(idxEvt1);
    expect(idxEvt3).toBeGreaterThan(idxEvt2);
    expect(idxEvt4).toBeGreaterThan(idxEvt3);
    expect(md).toContain('Rolou `2d20+3`: [14, 7] = **24**');
    expect(md).toContain('`[Mestre]`');

    // Secret hash must NEVER appear even in GM export
    expect(md).not.toContain('SUPER_SECRET_HASH_DO_NOT_LEAK');
    expect(md).not.toContain('gmSecretHash');
  });

  it('strips all hidden clocks, GM notes, gm_only events, and gmSecretHash when includePrivate is false (and by default)', () => {
    const snapshot = createFixtureSnapshot();
    const mdPublicExplicit = exportSessionMarkdown(snapshot, {
      includePrivate: false,
      exportedAt: new Date('2026-12-30T22:00:00.000Z'),
    });
    const mdDefault = exportSessionMarkdown(snapshot, {
      exportedAt: new Date('2026-12-30T22:00:00.000Z'),
    });

    expect(mdDefault).toBe(mdPublicExplicit);

    // Public data present
    expect(mdPublicExplicit).toContain('visibility: "public"');
    expect(mdPublicExplicit).toContain('**[4/6]** `●●●●○○` Derrubar o Transmissor Principal');
    expect(mdPublicExplicit).toContain('Sala de Relés do 5º Andar');
    expect(mdPublicExplicit).toContain('Rolou 3d6');
    expect(mdPublicExplicit).toContain('Sucesso Total');

    // Zero private leakage
    expect(mdPublicExplicit).not.toContain('SEGREDO_RELOGIO');
    expect(mdPublicExplicit).not.toContain('_(oculto)_');
    expect(mdPublicExplicit).not.toContain('SEGREDO_CENA_1');
    expect(mdPublicExplicit).not.toContain('SEGREDO_CENA_2');
    expect(mdPublicExplicit).not.toContain('Notas do Mestre');
    expect(mdPublicExplicit).not.toContain('SEGREDO_EVENTO_GM');
    expect(mdPublicExplicit).not.toContain('[Mestre]');
    expect(mdPublicExplicit).not.toContain('SUPER_SECRET_HASH_DO_NOT_LEAK');
    expect(mdPublicExplicit).not.toContain('javascript:alert(1)');
  });
});
