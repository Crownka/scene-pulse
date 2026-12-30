import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAMPAIGN_TITLE,
  DEFAULT_SYSTEM_NAME,
  MAX_CAMPAIGN_CLOCKS,
  MAX_CAMPAIGN_MARKDOWN_BYTES,
  MAX_CAMPAIGN_SCENES,
  MarkdownInputError,
  normalizeAudioUrl,
  parseCampaignMarkdown,
} from '../src/domain/markdown/parseCampaignMarkdown.js';

describe('parseCampaignMarkdown', () => {
  it('parses the realistic Portuguese example file operacao-corte-de-sinal.md cleanly', () => {
    const examplePath = resolve(
      process.cwd(),
      '..',
      'docs',
      'examples',
      'operacao-corte-de-sinal.md',
    );
    const raw = readFileSync(examplePath, 'utf8');

    const result = parseCampaignMarkdown(raw);

    expect(result.warnings).toEqual([]);
    expect(result.title).toBe('Operação Corte de Sinal');
    expect(result.systemName).toBe('Forged in the Dark');

    expect(result.scenes).toHaveLength(5);
    expect(result.scenes.map((scene) => scene.mood)).toEqual([
      'prep',
      'infiltration',
      'infiltration',
      'alert',
      'escape',
    ]);
    expect(result.scenes.map((scene) => scene.sortOrder)).toEqual([0, 1, 2, 3, 4]);
    expect(result.scenes[0]).toMatchObject({
      title: 'Galpão 14 — Briefing à Meia-Luz',
      mood: 'prep',
      audioUrl: 'https://cdn.scenepulse.example/audio/rain-warehouse-loop.mp3',
    });
    expect(result.scenes[0]?.gmNotes).toContain('Mara Lin');

    expect(result.clocks).toHaveLength(5);
    expect(result.clocks).toEqual([
      {
        title: 'Derrubar o Transmissor Principal',
        segments: 6,
        filled: 0,
        visibility: 'public',
      },
      {
        title: 'Patrulha do Andar Técnico em Alerta',
        segments: 4,
        filled: 0,
        visibility: 'public',
      },
      {
        title: 'Janela de Passagem do Comboio',
        segments: 6,
        filled: 0,
        visibility: 'public',
      },
      {
        title: 'Rastreamento da Equipe pela Contra-Inteligência',
        segments: 8,
        filled: 0,
        visibility: 'hidden',
      },
      {
        title: 'Traição do Contato no Cais',
        segments: 4,
        filled: 0,
        visibility: 'hidden',
      },
    ]);
  });

  it('supports both Portuguese and English headings, field labels, visibility tokens, and CRLF', () => {
    const raw = [
      '---',
      'title: "Midnight Heist"',
      "system: 'Blades in the Dark'",
      '---',
      '',
      '## Scenes',
      '* [PREP] Safehouse Briefing | audio: http://audio.example.com/rain | notes: Keep tension high',
      '- [escape] Rooftop Chase | notas: Guard hound leaps across the alley',
      '',
      '## Clocks',
      '- [4] City Watch Response (public)',
      '- [6] Vault Lock (público)',
      '- [8] Rival Crew Ambush (oculto)',
      '- [4] Informant Betrayal (Fase 1) (hidden)',
      '- [6] Backup Alarm (publico)',
    ].join('\r\n');

    const result = parseCampaignMarkdown(raw);

    expect(result.warnings).toEqual([]);
    expect(result.title).toBe('Midnight Heist');
    expect(result.systemName).toBe('Blades in the Dark');
    expect(result.scenes).toEqual([
      {
        title: 'Safehouse Briefing',
        mood: 'prep',
        audioUrl: 'http://audio.example.com/rain',
        gmNotes: 'Keep tension high',
        sortOrder: 0,
      },
      {
        title: 'Rooftop Chase',
        mood: 'escape',
        audioUrl: null,
        gmNotes: 'Guard hound leaps across the alley',
        sortOrder: 1,
      },
    ]);
    expect(result.clocks).toEqual([
      { title: 'City Watch Response', segments: 4, filled: 0, visibility: 'public' },
      { title: 'Vault Lock', segments: 6, filled: 0, visibility: 'public' },
      { title: 'Rival Crew Ambush', segments: 8, filled: 0, visibility: 'hidden' },
      { title: 'Informant Betrayal (Fase 1)', segments: 4, filled: 0, visibility: 'hidden' },
      { title: 'Backup Alarm', segments: 6, filled: 0, visibility: 'public' },
    ]);
  });

  it('collects structured warnings for malformed lines without failing the entire import', () => {
    const raw = `---
title: Mesa Resiliente
linha_invalida_sem_dois_pontos
system: Fate Core
---

## Cenas
- [prep] Cena Válida 1 | notas: Tudo certo aqui
- [panic] Mood Inexistente
- Cena sem colchetes de mood
Texto solto sem marcador de lista
- [alert] Cena com Campo Estranho | desconhecido: valor | notas: Nota preservada

## Relógios
- [6] Relógio Válido (public)
- [5] Segmentos Inválidos (public)
- [4] Sem Visibilidade Informada
- [8] Visibilidade Incorreta (segredo)
- Relógio sem colchetes (oculto)
- [8] Segundo Relógio Válido (oculto)
`;

    const result = parseCampaignMarkdown(raw);

    expect(result.title).toBe('Mesa Resiliente');
    expect(result.systemName).toBe('Fate Core');

    expect(result.scenes).toHaveLength(2);
    expect(result.scenes[0]).toMatchObject({
      title: 'Cena Válida 1',
      mood: 'prep',
      sortOrder: 0,
    });
    expect(result.scenes[1]).toMatchObject({
      title: 'Cena com Campo Estranho',
      mood: 'alert',
      gmNotes: 'Nota preservada',
      sortOrder: 1,
    });

    expect(result.clocks).toEqual([
      { title: 'Relógio Válido', segments: 6, filled: 0, visibility: 'public' },
      { title: 'Segundo Relógio Válido', segments: 8, filled: 0, visibility: 'hidden' },
    ]);

    const codes = result.warnings.map((w) => w.code);
    expect(codes).toContain('INVALID_FRONTMATTER_LINE');
    expect(codes).toContain('INVALID_SCENE_MOOD');
    expect(codes).toContain('MALFORMED_SCENE_LINE');
    expect(codes).toContain('UNKNOWN_SCENE_FIELD');
    expect(codes).toContain('INVALID_CLOCK_SEGMENTS');
    expect(codes).toContain('MISSING_CLOCK_VISIBILITY');
    expect(codes).toContain('INVALID_CLOCK_VISIBILITY');
    expect(codes).toContain('MALFORMED_CLOCK_LINE');

    for (const warning of result.warnings) {
      expect(warning.line).toBeGreaterThan(0);
      expect(warning.message.length).toBeGreaterThan(0);
    }
  });

  it('rejects javascript: and non-http(s) audio URLs safely while preserving the scene', () => {
    const raw = `---
title: Teste de Segurança
system: Cyberpunk
---

## Cenas
- [infiltration] Terminal Hackeado | audio: javascript:alert(1) | notas: Não aceitar XSS
- [alert] Sirene Falsa | audio: JAVASCRIPT:void(0)
- [prep] Arquivo Local | audio: file:///etc/passwd
- [escape] Data URI | audio: data:text/html,<script>alert(1)</script>
- [prep] Áudio Seguro | audio: https://EXAMPLE.COM/Track.mp3?v=1
`;

    const result = parseCampaignMarkdown(raw);

    expect(result.scenes).toHaveLength(5);
    expect(result.scenes[0]?.audioUrl).toBeNull();
    expect(result.scenes[0]?.gmNotes).toBe('Não aceitar XSS');
    expect(result.scenes[1]?.audioUrl).toBeNull();
    expect(result.scenes[2]?.audioUrl).toBeNull();
    expect(result.scenes[3]?.audioUrl).toBeNull();
    expect(result.scenes[4]?.audioUrl).toBe('https://example.com/Track.mp3?v=1');

    const audioWarnings = result.warnings.filter((w) => w.code === 'INVALID_AUDIO_URL');
    expect(audioWarnings).toHaveLength(4);
    expect(normalizeAudioUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeAudioUrl('ftp://files.example.com/a.mp3')).toBeNull();
    expect(normalizeAudioUrl('https://cdn.example.com/music.ogg')).toBe(
      'https://cdn.example.com/music.ogg',
    );
  });

  it('falls back gracefully when frontmatter is missing or unclosed', () => {
    const noFrontmatter = `# Título pelo H1

## Cenas
- [prep] Cena Única
`;
    const parsedNoFm = parseCampaignMarkdown(noFrontmatter);
    expect(parsedNoFm.title).toBe('Título pelo H1');
    expect(parsedNoFm.systemName).toBe(DEFAULT_SYSTEM_NAME);
    expect(parsedNoFm.warnings.map((w) => w.code)).toContain('MISSING_SYSTEM');

    const unclosed = `---
title: Não Fechado
## Cenas
- [prep] Cena Salva
`;
    const parsedUnclosed = parseCampaignMarkdown(unclosed);
    expect(parsedUnclosed.title).toBe(DEFAULT_CAMPAIGN_TITLE);
    expect(parsedUnclosed.scenes).toHaveLength(1);
    expect(parsedUnclosed.warnings.map((w) => w.code)).toContain('UNCLOSED_FRONTMATTER');
  });

  it('enforces empty input, byte size limit, and max item count limits', () => {
    expect(() => parseCampaignMarkdown('')).toThrowError(MarkdownInputError);
    expect(() => parseCampaignMarkdown('   \n\t  ')).toThrowError(MarkdownInputError);

    try {
      parseCampaignMarkdown('   ');
    } catch (error) {
      expect(error).toBeInstanceOf(MarkdownInputError);
      expect((error as MarkdownInputError).code).toBe('EMPTY_INPUT');
    }

    const oversized = `---\ntitle: Grande\nsystem: Teste\n---\n${'a'.repeat(MAX_CAMPAIGN_MARKDOWN_BYTES + 1)}`;
    expect(() => parseCampaignMarkdown(oversized)).toThrowError(MarkdownInputError);

    try {
      parseCampaignMarkdown(oversized);
    } catch (error) {
      expect(error).toBeInstanceOf(MarkdownInputError);
      expect((error as MarkdownInputError).code).toBe('INPUT_TOO_LARGE');
    }

    // Multi-byte UTF-8 check: 'é' is 2 bytes in UTF-8
    const multiByteOversized = 'é'.repeat(Math.floor(MAX_CAMPAIGN_MARKDOWN_BYTES / 2) + 1);
    expect(() => parseCampaignMarkdown(multiByteOversized)).toThrowError(MarkdownInputError);

    // Max scenes and clocks limits
    const manyScenes = Array.from(
      { length: MAX_CAMPAIGN_SCENES + 5 },
      (_, idx) => `- [prep] Cena ${idx + 1}`,
    ).join('\n');
    const manyClocks = Array.from(
      { length: MAX_CAMPAIGN_CLOCKS + 3 },
      (_, idx) => `- [4] Relógio ${idx + 1} (public)`,
    ).join('\n');

    const capped = parseCampaignMarkdown(
      `---\ntitle: Limites\nsystem: FitD\n---\n## Cenas\n${manyScenes}\n## Relógios\n${manyClocks}`,
    );

    expect(capped.scenes).toHaveLength(MAX_CAMPAIGN_SCENES);
    expect(capped.clocks).toHaveLength(MAX_CAMPAIGN_CLOCKS);
    expect(capped.warnings.map((w) => w.code)).toContain('MAX_SCENES_EXCEEDED');
    expect(capped.warnings.map((w) => w.code)).toContain('MAX_CLOCKS_EXCEEDED');
  });
});
