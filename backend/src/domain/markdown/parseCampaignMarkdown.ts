import { z } from 'zod';
import {
  CLOCK_SEGMENTS,
  CLOCK_VISIBILITIES,
  SCENE_MOODS,
  type ClockSegments,
  type ClockVisibility,
  type SceneMood,
} from '../session/types.js';

export const MAX_CAMPAIGN_MARKDOWN_BYTES = 100 * 1024; // 100 KiB
export const MAX_CAMPAIGN_SCENES = 100;
export const MAX_CAMPAIGN_CLOCKS = 50;
export const MAX_TITLE_LENGTH = 200;
export const MAX_SYSTEM_NAME_LENGTH = 120;
export const MAX_AUDIO_URL_LENGTH = 2048;
export const MAX_GM_NOTES_LENGTH = 5000;

export const DEFAULT_CAMPAIGN_TITLE = 'Sessão Sem Título';
export const DEFAULT_SYSTEM_NAME = 'Sistema Narrativo';

export type MarkdownInputErrorCode = 'EMPTY_INPUT' | 'INPUT_TOO_LARGE';

export class MarkdownInputError extends Error {
  public readonly code: MarkdownInputErrorCode;

  constructor(code: MarkdownInputErrorCode, message: string) {
    super(message);
    this.name = 'MarkdownInputError';
    this.code = code;
  }
}

export type MarkdownWarningSection =
  | 'frontmatter'
  | 'scenes'
  | 'clocks'
  | 'document';

export type MarkdownWarningCode =
  | 'UNCLOSED_FRONTMATTER'
  | 'INVALID_FRONTMATTER_LINE'
  | 'MISSING_TITLE'
  | 'MISSING_SYSTEM'
  | 'MALFORMED_SCENE_LINE'
  | 'INVALID_SCENE_MOOD'
  | 'INVALID_SCENE_TITLE'
  | 'INVALID_AUDIO_URL'
  | 'INVALID_SCENE_NOTES'
  | 'UNKNOWN_SCENE_FIELD'
  | 'MAX_SCENES_EXCEEDED'
  | 'MALFORMED_CLOCK_LINE'
  | 'INVALID_CLOCK_SEGMENTS'
  | 'MISSING_CLOCK_VISIBILITY'
  | 'INVALID_CLOCK_VISIBILITY'
  | 'INVALID_CLOCK_TITLE'
  | 'MAX_CLOCKS_EXCEEDED';

export interface MarkdownWarning {
  line: number;
  section: MarkdownWarningSection;
  code: MarkdownWarningCode;
  message: string;
  raw?: string;
}

export const sceneMoodSchema = z.enum(SCENE_MOODS);
export const clockSegmentsSchema = z.union([
  z.literal(CLOCK_SEGMENTS[0]),
  z.literal(CLOCK_SEGMENTS[1]),
  z.literal(CLOCK_SEGMENTS[2]),
]);
export const clockVisibilitySchema = z.enum(CLOCK_VISIBILITIES);

export const parsedSceneSchema = z.object({
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
  mood: sceneMoodSchema,
  audioUrl: z.string().url().max(MAX_AUDIO_URL_LENGTH).nullable(),
  gmNotes: z.string().max(MAX_GM_NOTES_LENGTH),
  sortOrder: z.number().int().min(0),
});

export const parsedClockSchema = z.object({
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
  segments: clockSegmentsSchema,
  filled: z.literal(0),
  visibility: clockVisibilitySchema,
});

export const parsedCampaignSchema = z.object({
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
  systemName: z.string().trim().min(1).max(MAX_SYSTEM_NAME_LENGTH),
  scenes: z.array(parsedSceneSchema),
  clocks: z.array(parsedClockSchema),
});

export type ParsedScene = z.infer<typeof parsedSceneSchema>;
export type ParsedClock = z.infer<typeof parsedClockSchema>;

export interface ParsedCampaignMarkdown {
  title: string;
  systemName: string;
  scenes: ParsedScene[];
  clocks: ParsedClock[];
  warnings: MarkdownWarning[];
}

type ParserSection = 'none' | 'scenes' | 'clocks' | 'other';

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function unquoteYamlValue(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function normalizeAudioUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_AUDIO_URL_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeVisibilityToken(rawToken: string): ClockVisibility | null {
  const normalized = stripDiacritics(rawToken.trim().toLowerCase());
  if (normalized === 'public' || normalized === 'publico') {
    return 'public';
  }
  if (normalized === 'hidden' || normalized === 'oculto') {
    return 'hidden';
  }
  return null;
}

function classifySectionHeading(headingText: string): ParserSection {
  const normalized = stripDiacritics(
    headingText.replace(/\s+#+\s*$/, '').trim().toLowerCase(),
  );
  if (normalized === 'cenas' || normalized === 'scenes') {
    return 'scenes';
  }
  if (normalized === 'relogios' || normalized === 'clocks') {
    return 'clocks';
  }
  return 'other';
}

function parseClockSegments(raw: string): ClockSegments | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = clockSegmentsSchema.safeParse(Number(trimmed));
  return parsed.success ? parsed.data : null;
}

function parseSceneLine(
  bulletBody: string,
  lineNumber: number,
  rawLine: string,
  sortOrder: number,
  warnings: MarkdownWarning[],
): ParsedScene | null {
  const headMatch = /^\[([^\]]+)\]\s*(.+)$/.exec(bulletBody);
  if (!headMatch) {
    warnings.push({
      line: lineNumber,
      section: 'scenes',
      code: 'MALFORMED_SCENE_LINE',
      message:
        'Linha de cena malformada. Esperado: "- [mood] Nome da Cena | audio: https://... | notas: ..."',
      raw: rawLine,
    });
    return null;
  }

  const rawMood = (headMatch[1] ?? '').trim().toLowerCase();
  const moodResult = sceneMoodSchema.safeParse(rawMood);
  if (!moodResult.success) {
    warnings.push({
      line: lineNumber,
      section: 'scenes',
      code: 'INVALID_SCENE_MOOD',
      message: `Mood de cena inválido "${headMatch[1] ?? ''}". Valores aceitos: ${SCENE_MOODS.join(', ')}.`,
      raw: rawLine,
    });
    return null;
  }

  const segments = (headMatch[2] ?? '').split('|').map((part) => part.trim());
  const rawTitle = segments[0] ?? '';

  const titleCheck = z.string().trim().min(1).max(MAX_TITLE_LENGTH).safeParse(rawTitle);
  if (!titleCheck.success) {
    warnings.push({
      line: lineNumber,
      section: 'scenes',
      code: 'INVALID_SCENE_TITLE',
      message: `Título da cena vazio ou acima de ${MAX_TITLE_LENGTH} caracteres.`,
      raw: rawLine,
    });
    return null;
  }

  let audioUrl: string | null = null;
  let gmNotes = '';

  for (let i = 1; i < segments.length; i += 1) {
    const part = segments[i] ?? '';
    if (part.length === 0) {
      continue;
    }

    const fieldMatch = /^(audio|notas|notes)\s*:\s*(.*)$/i.exec(part);
    if (!fieldMatch) {
      warnings.push({
        line: lineNumber,
        section: 'scenes',
        code: 'UNKNOWN_SCENE_FIELD',
        message: `Campo não reconhecido na cena: "${part}". Use "audio:" ou "notas:".`,
        raw: rawLine,
      });
      continue;
    }

    const fieldKey = (fieldMatch[1] ?? '').toLowerCase();
    const fieldValue = (fieldMatch[2] ?? '').trim();

    if (fieldKey === 'audio') {
      if (fieldValue.length === 0) {
        audioUrl = null;
        continue;
      }
      const normalized = normalizeAudioUrl(fieldValue);
      if (normalized === null) {
        warnings.push({
          line: lineNumber,
          section: 'scenes',
          code: 'INVALID_AUDIO_URL',
          message: `URL de áudio rejeitada ("${fieldValue}"). Apenas URLs válidas http:// ou https:// são permitidas.`,
          raw: rawLine,
        });
        audioUrl = null;
      } else {
        audioUrl = normalized;
      }
    } else {
      if (fieldValue.length > MAX_GM_NOTES_LENGTH) {
        warnings.push({
          line: lineNumber,
          section: 'scenes',
          code: 'INVALID_SCENE_NOTES',
          message: `Notas do Mestre excedem o limite de ${MAX_GM_NOTES_LENGTH} caracteres e foram truncadas.`,
          raw: rawLine,
        });
        gmNotes = fieldValue.slice(0, MAX_GM_NOTES_LENGTH);
      } else {
        gmNotes = fieldValue;
      }
    }
  }

  const validated = parsedSceneSchema.safeParse({
    title: titleCheck.data,
    mood: moodResult.data,
    audioUrl,
    gmNotes,
    sortOrder,
  });

  if (!validated.success) {
    warnings.push({
      line: lineNumber,
      section: 'scenes',
      code: 'MALFORMED_SCENE_LINE',
      message: validated.error.issues.map((issue) => issue.message).join('; '),
      raw: rawLine,
    });
    return null;
  }

  return validated.data;
}

function parseClockLine(
  bulletBody: string,
  lineNumber: number,
  rawLine: string,
  warnings: MarkdownWarning[],
): ParsedClock | null {
  const headMatch = /^\[([^\]]+)\]\s*(.+)$/.exec(bulletBody);
  if (!headMatch) {
    warnings.push({
      line: lineNumber,
      section: 'clocks',
      code: 'MALFORMED_CLOCK_LINE',
      message:
        'Linha de relógio malformada. Esperado: "- [4|6|8] Nome do Relógio (public|hidden)"',
      raw: rawLine,
    });
    return null;
  }

  const segments = parseClockSegments(headMatch[1] ?? '');
  if (segments === null) {
    warnings.push({
      line: lineNumber,
      section: 'clocks',
      code: 'INVALID_CLOCK_SEGMENTS',
      message: `Quantidade de segmentos inválida "[${headMatch[1] ?? ''}]". Valores aceitos: 4, 6 ou 8.`,
      raw: rawLine,
    });
    return null;
  }

  const remainder = (headMatch[2] ?? '').trim();
  const visibilityMatch = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(remainder);
  if (!visibilityMatch) {
    warnings.push({
      line: lineNumber,
      section: 'clocks',
      code: 'MISSING_CLOCK_VISIBILITY',
      message:
        'Visibilidade do relógio ausente. Informe "(public)", "(hidden)", "(público)" ou "(oculto)".',
      raw: rawLine,
    });
    return null;
  }

  const rawTitle = (visibilityMatch[1] ?? '').trim();
  const rawVisibility = (visibilityMatch[2] ?? '').trim();
  const visibility = normalizeVisibilityToken(rawVisibility);

  if (visibility === null) {
    warnings.push({
      line: lineNumber,
      section: 'clocks',
      code: 'INVALID_CLOCK_VISIBILITY',
      message: `Visibilidade de relógio inválida "(${rawVisibility})". Use public, hidden, público ou oculto.`,
      raw: rawLine,
    });
    return null;
  }

  const titleCheck = z.string().trim().min(1).max(MAX_TITLE_LENGTH).safeParse(rawTitle);
  if (!titleCheck.success) {
    warnings.push({
      line: lineNumber,
      section: 'clocks',
      code: 'INVALID_CLOCK_TITLE',
      message: `Título do relógio vazio ou acima de ${MAX_TITLE_LENGTH} caracteres.`,
      raw: rawLine,
    });
    return null;
  }

  const validated = parsedClockSchema.safeParse({
    title: titleCheck.data,
    segments,
    filled: 0,
    visibility,
  });

  if (!validated.success) {
    warnings.push({
      line: lineNumber,
      section: 'clocks',
      code: 'MALFORMED_CLOCK_LINE',
      message: validated.error.issues.map((issue) => issue.message).join('; '),
      raw: rawLine,
    });
    return null;
  }

  return validated.data;
}

export function parseCampaignMarkdown(raw: string): ParsedCampaignMarkdown {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new MarkdownInputError(
      'EMPTY_INPUT',
      'O arquivo Markdown está vazio ou contém apenas espaços em branco.',
    );
  }

  const byteSize = Buffer.byteLength(raw, 'utf8');
  if (byteSize > MAX_CAMPAIGN_MARKDOWN_BYTES) {
    throw new MarkdownInputError(
      'INPUT_TOO_LARGE',
      `O arquivo Markdown (${byteSize} bytes) excede o limite máximo de ${MAX_CAMPAIGN_MARKDOWN_BYTES} bytes.`,
    );
  }

  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const warnings: MarkdownWarning[] = [];

  let frontmatterTitle: string | null = null;
  let frontmatterSystem: string | null = null;
  let bodyStartIndex = 0;

  if ((lines[0] ?? '').trim() === '---') {
    let closingIndex = -1;
    for (let i = 1; i < lines.length; i += 1) {
      if ((lines[i] ?? '').trim() === '---') {
        closingIndex = i;
        break;
      }
    }

    if (closingIndex === -1) {
      warnings.push({
        line: 1,
        section: 'frontmatter',
        code: 'UNCLOSED_FRONTMATTER',
        message: 'Frontmatter YAML iniciado com "---" não foi fechado com "---".',
        raw: lines[0],
      });
      bodyStartIndex = 1;
    } else {
      for (let i = 1; i < closingIndex; i += 1) {
        const rawLine = lines[i] ?? '';
        const trimmed = rawLine.trim();
        if (trimmed.length === 0 || trimmed.startsWith('#')) {
          continue;
        }

        const kvMatch = /^([A-Za-zÀ-ÿ_][\wÀ-ÿ-]*)\s*:\s*(.*)$/.exec(trimmed);
        if (!kvMatch) {
          warnings.push({
            line: i + 1,
            section: 'frontmatter',
            code: 'INVALID_FRONTMATTER_LINE',
            message: `Linha de frontmatter inválida: "${trimmed}".`,
            raw: rawLine,
          });
          continue;
        }

        const key = stripDiacritics((kvMatch[1] ?? '').toLowerCase());
        const value = unquoteYamlValue(kvMatch[2] ?? '');

        if (key === 'title' || key === 'titulo') {
          const checked = z.string().trim().min(1).max(MAX_TITLE_LENGTH).safeParse(value);
          if (checked.success) {
            frontmatterTitle = checked.data;
          } else {
            warnings.push({
              line: i + 1,
              section: 'frontmatter',
              code: 'INVALID_FRONTMATTER_LINE',
              message: `Valor inválido para "title" no frontmatter.`,
              raw: rawLine,
            });
          }
        } else if (key === 'system' || key === 'systemname' || key === 'sistema') {
          const checked = z
            .string()
            .trim()
            .min(1)
            .max(MAX_SYSTEM_NAME_LENGTH)
            .safeParse(value);
          if (checked.success) {
            frontmatterSystem = checked.data;
          } else {
            warnings.push({
              line: i + 1,
              section: 'frontmatter',
              code: 'INVALID_FRONTMATTER_LINE',
              message: `Valor inválido para "system" no frontmatter.`,
              raw: rawLine,
            });
          }
        }
      }

      bodyStartIndex = closingIndex + 1;
    }
  }

  let headingTitleFallback: string | null = null;
  let currentSection: ParserSection = 'none';
  const scenes: ParsedScene[] = [];
  const clocks: ParsedClock[] = [];
  let scenesLimitWarned = false;
  let clocksLimitWarned = false;

  for (let i = bodyStartIndex; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    const trimmed = rawLine.trim();
    const lineNumber = i + 1;

    if (trimmed.length === 0 || trimmed.startsWith('<!--')) {
      continue;
    }

    const h1Match = /^#\s+(.+)$/.exec(trimmed);
    if (h1Match) {
      if (headingTitleFallback === null) {
        const candidate = (h1Match[1] ?? '').replace(/\s+#+\s*$/, '').trim();
        if (candidate.length > 0 && candidate.length <= MAX_TITLE_LENGTH) {
          headingTitleFallback = candidate;
        }
      }
      currentSection = 'none';
      continue;
    }

    const h2Match = /^##\s+(.+)$/.exec(trimmed);
    if (h2Match) {
      currentSection = classifySectionHeading(h2Match[1] ?? '');
      continue;
    }

    if (/^###+\s+/.test(trimmed)) {
      continue;
    }

    if (currentSection === 'scenes') {
      const bulletMatch = /^[-*]\s+(.+)$/.exec(trimmed);
      if (!bulletMatch) {
        warnings.push({
          line: lineNumber,
          section: 'scenes',
          code: 'MALFORMED_SCENE_LINE',
          message: 'Item fora do formato de lista na seção de cenas.',
          raw: rawLine,
        });
        continue;
      }

      if (scenes.length >= MAX_CAMPAIGN_SCENES) {
        if (!scenesLimitWarned) {
          warnings.push({
            line: lineNumber,
            section: 'scenes',
            code: 'MAX_SCENES_EXCEEDED',
            message: `Limite máximo de ${MAX_CAMPAIGN_SCENES} cenas excedido; cenas adicionais foram ignoradas.`,
            raw: rawLine,
          });
          scenesLimitWarned = true;
        }
        continue;
      }

      const parsedScene = parseSceneLine(
        bulletMatch[1] ?? '',
        lineNumber,
        rawLine,
        scenes.length,
        warnings,
      );
      if (parsedScene) {
        scenes.push(parsedScene);
      }
      continue;
    }

    if (currentSection === 'clocks') {
      const bulletMatch = /^[-*]\s+(.+)$/.exec(trimmed);
      if (!bulletMatch) {
        warnings.push({
          line: lineNumber,
          section: 'clocks',
          code: 'MALFORMED_CLOCK_LINE',
          message: 'Item fora do formato de lista na seção de relógios.',
          raw: rawLine,
        });
        continue;
      }

      if (clocks.length >= MAX_CAMPAIGN_CLOCKS) {
        if (!clocksLimitWarned) {
          warnings.push({
            line: lineNumber,
            section: 'clocks',
            code: 'MAX_CLOCKS_EXCEEDED',
            message: `Limite máximo de ${MAX_CAMPAIGN_CLOCKS} relógios excedido; relógios adicionais foram ignorados.`,
            raw: rawLine,
          });
          clocksLimitWarned = true;
        }
        continue;
      }

      const parsedClock = parseClockLine(
        bulletMatch[1] ?? '',
        lineNumber,
        rawLine,
        warnings,
      );
      if (parsedClock) {
        clocks.push(parsedClock);
      }
    }
  }

  let title = frontmatterTitle ?? headingTitleFallback;
  if (!title) {
    title = DEFAULT_CAMPAIGN_TITLE;
    warnings.push({
      line: 1,
      section: 'document',
      code: 'MISSING_TITLE',
      message: `Título não encontrado no frontmatter nem em título H1; usando "${DEFAULT_CAMPAIGN_TITLE}".`,
    });
  }

  let systemName = frontmatterSystem;
  if (!systemName) {
    systemName = DEFAULT_SYSTEM_NAME;
    warnings.push({
      line: 1,
      section: 'document',
      code: 'MISSING_SYSTEM',
      message: `Sistema não informado no frontmatter ("system"); usando "${DEFAULT_SYSTEM_NAME}".`,
    });
  }

  const finalCheck = parsedCampaignSchema.parse({
    title,
    systemName,
    scenes,
    clocks,
  });

  return {
    ...finalCheck,
    warnings,
  };
}
