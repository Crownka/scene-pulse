import type {
  ClockRecord,
  ParticipantRecord,
  SafeSessionRecord,
  SceneMood,
  SceneRecord,
  SessionEventRecord,
  SessionRecord,
} from '../session/types.js';
import { normalizeAudioUrl } from './parseCampaignMarkdown.js';

export type ExportableSession = SafeSessionRecord & {
  gmSecretHash?: string;
};

export type ExportableScene = Omit<SceneRecord, 'gmNotes'> & {
  gmNotes?: string;
};

export interface SessionExportSnapshot {
  session: ExportableSession | SessionRecord;
  participants: readonly ParticipantRecord[];
  scenes: readonly ExportableScene[];
  clocks: readonly ClockRecord[];
  events: readonly SessionEventRecord[];
}

export interface ExportSessionMarkdownOptions {
  includePrivate?: boolean;
  exportedAt?: Date | string;
}

const MOOD_LABELS: Record<SceneMood, string> = {
  prep: 'Preparação (`prep`)',
  infiltration: 'Infiltração (`infiltration`)',
  alert: 'Alerta (`alert`)',
  escape: 'Fuga (`escape`)',
};

const OUTCOME_LABELS: Record<string, string> = {
  critical: 'Crítico',
  full_success: 'Sucesso Total',
  partial_success: 'Sucesso Parcial',
  failure: 'Falha',
};

function escapeYamlString(value: string): string {
  return JSON.stringify(value.replace(/\r?\n/g, ' '));
}

function toIsoTimestamp(value: Date | string): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date(0).toISOString() : value.toISOString();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

function toSortableMillis(value: Date | string): number {
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function formatEventTime(value: Date | string): string {
  const iso = toIsoTimestamp(value);
  const timeMatch = /T(\d{2}:\d{2}:\d{2})/.exec(iso);
  return timeMatch?.[1] ?? iso;
}

function renderClockBar(filled: number, segments: number): string {
  const safeSegments = Math.max(0, segments);
  const safeFilled = Math.min(Math.max(0, filled), safeSegments);
  return `${'●'.repeat(safeFilled)}${'○'.repeat(safeSegments - safeFilled)}`;
}

function formatDiceRollPayload(payload: Record<string, unknown>): string {
  if (Array.isArray(payload.dice) && typeof payload.outcome === 'string') {
    const diceText = payload.dice.map((d) => String(d)).join(', ');
    const outcomeLabel = OUTCOME_LABELS[payload.outcome] ?? payload.outcome;
    const pool =
      typeof payload.poolSize === 'number' ? `${payload.poolSize}d6` : 'reserva d6';
    const metaParts: string[] = [];
    if (typeof payload.position === 'string') {
      metaParts.push(`posição: ${payload.position}`);
    }
    if (typeof payload.effect === 'string') {
      metaParts.push(`efeito: ${payload.effect}`);
    }
    if (payload.disadvantage === true) {
      metaParts.push('desvantagem');
    }
    const metaSuffix = metaParts.length > 0 ? ` (${metaParts.join(', ')})` : '';
    const selected =
      typeof payload.selectedDie === 'number'
        ? ` — dado escolhido: **${payload.selectedDie}**`
        : '';
    return `Rolou ${pool}${metaSuffix}: [${diceText}]${selected} → **${outcomeLabel}**`;
  }

  if (typeof payload.expression === 'string' && Array.isArray(payload.rolls)) {
    const rollsText = payload.rolls.map((r) => String(r)).join(', ');
    const totalText =
      typeof payload.total === 'number' ? ` = **${payload.total}**` : '';
    return `Rolou \`${payload.expression}\`: [${rollsText}]${totalText}`;
  }

  return `Rolagem registrada: \`${JSON.stringify(payload)}\``;
}

function formatEventDetails(event: SessionEventRecord): string {
  const { payload } = event;

  switch (event.type) {
    case 'dice_roll':
      return formatDiceRollPayload(payload);

    case 'clock_updated': {
      const title =
        typeof payload.clockTitle === 'string'
          ? payload.clockTitle
          : typeof payload.title === 'string'
            ? payload.title
            : 'Relógio';
      const filled = typeof payload.filled === 'number' ? payload.filled : null;
      const segments = typeof payload.segments === 'number' ? payload.segments : null;
      const previousFilled =
        typeof payload.previousFilled === 'number' ? payload.previousFilled : null;

      if (filled !== null && segments !== null && previousFilled !== null) {
        return `Atualizou relógio **${title}**: \`[${previousFilled}/${segments}]\` → \`[${filled}/${segments}]\``;
      }
      if (filled !== null && segments !== null) {
        return `Atualizou relógio **${title}** para \`[${filled}/${segments}]\``;
      }
      return `Atualizou relógio **${title}**`;
    }

    case 'scene_changed': {
      const sceneTitle =
        typeof payload.sceneTitle === 'string'
          ? payload.sceneTitle
          : typeof payload.title === 'string'
            ? payload.title
            : 'Cena';
      const mood = typeof payload.mood === 'string' ? ` (\`${payload.mood}\`)` : '';
      return `Mudou a cena ativa para **${sceneTitle}**${mood}`;
    }

    case 'system_note': {
      const text =
        typeof payload.message === 'string'
          ? payload.message
          : typeof payload.note === 'string'
            ? payload.note
            : typeof payload.text === 'string'
              ? payload.text
              : JSON.stringify(payload);
      return text;
    }
  }
}

export function exportSessionMarkdown(
  snapshot: SessionExportSnapshot,
  options?: ExportSessionMarkdownOptions,
): string {
  const includePrivate = options?.includePrivate === true;
  const exportedAtIso = toIsoTimestamp(options?.exportedAt ?? new Date());

  // Destructure out gmSecretHash so it can never be referenced or serialized.
  const { gmSecretHash: _neverExportSecret, ...safeSession } = snapshot.session;

  const sortedScenes = [...snapshot.scenes].sort((a, b) => a.sortOrder - b.sortOrder);
  const activeScene =
    safeSession.activeSceneId !== null
      ? sortedScenes.find((scene) => scene.id === safeSession.activeSceneId) ?? null
      : null;

  const visibleClocks = includePrivate
    ? [...snapshot.clocks]
    : snapshot.clocks.filter((clock) => clock.visibility === 'public');

  const visibleEvents = (
    includePrivate
      ? [...snapshot.events]
      : snapshot.events.filter((event) => event.visibility === 'public')
  ).sort((a, b) => toSortableMillis(a.createdAt) - toSortableMillis(b.createdAt));

  const lines: string[] = [];

  // YAML frontmatter (Obsidian-ready)
  lines.push('---');
  lines.push(`title: ${escapeYamlString(safeSession.title)}`);
  lines.push(`system: ${escapeYamlString(safeSession.systemName)}`);
  lines.push(`invite_code: ${escapeYamlString(safeSession.inviteCode)}`);
  lines.push(`current_mood: ${escapeYamlString(safeSession.currentMood)}`);
  lines.push(`visibility: ${escapeYamlString(includePrivate ? 'gm_full' : 'public')}`);
  lines.push(`exported_at: ${escapeYamlString(exportedAtIso)}`);
  lines.push('tags:');
  lines.push('  - rpg');
  lines.push('  - scene-pulse');
  lines.push('---');
  lines.push('');

  // Session header
  lines.push(`# ${safeSession.title}`);
  lines.push('');
  lines.push(`- **Sistema:** ${safeSession.systemName}`);
  lines.push(`- **Código da Mesa:** \`${safeSession.inviteCode}\``);
  lines.push(`- **Ritmo Atual:** ${MOOD_LABELS[safeSession.currentMood]}`);
  if (activeScene) {
    lines.push(`- **Cena Ativa:** ${activeScene.title}`);
  }
  lines.push(
    `- **Modo de Exportação:** ${includePrivate ? 'Completo (Mestre)' : 'Público (Jogadores)'}`,
  );

  if (snapshot.participants.length > 0) {
    const participantsSummary = snapshot.participants
      .map((p) => `${p.nickname} (${p.role === 'gm' ? 'Mestre' : 'Jogador'})`)
      .join(', ');
    lines.push(`- **Participantes:** ${participantsSummary}`);
  }

  lines.push('');

  // Clocks section
  lines.push('## Relógios');
  lines.push('');
  if (visibleClocks.length === 0) {
    lines.push('_Nenhum relógio disponível._');
  } else {
    for (const clock of visibleClocks) {
      const bar = renderClockBar(clock.filled, clock.segments);
      const statusBadge = clock.filled >= clock.segments ? ' ✅' : '';
      const hiddenBadge =
        includePrivate && clock.visibility === 'hidden' ? ' _(oculto)_' : '';
      lines.push(
        `- **[${clock.filled}/${clock.segments}]** \`${bar}\` ${clock.title}${statusBadge}${hiddenBadge}`,
      );
    }
  }
  lines.push('');

  // Scenes section
  lines.push('## Cenas');
  lines.push('');
  if (sortedScenes.length === 0) {
    lines.push('_Nenhuma cena cadastrada._');
  } else {
    for (const scene of sortedScenes) {
      const activeBadge =
        safeSession.activeSceneId === scene.id ? ' **(Cena Ativa)**' : '';
      const safeAudioUrl =
        scene.audioUrl !== null ? normalizeAudioUrl(scene.audioUrl) : null;
      const audioSuffix =
        safeAudioUrl !== null ? ` — [Áudio](${safeAudioUrl})` : '';

      lines.push(`- \`[${scene.mood}]\` **${scene.title}**${activeBadge}${audioSuffix}`);

      if (includePrivate && typeof scene.gmNotes === 'string' && scene.gmNotes.trim().length > 0) {
        lines.push('  > [!note] Notas do Mestre');
        for (const noteLine of scene.gmNotes.trim().split(/\r?\n/)) {
          lines.push(`  > ${noteLine}`);
        }
      }
    }
  }
  lines.push('');

  // Timeline section
  lines.push('## Linha do Tempo');
  lines.push('');
  if (visibleEvents.length === 0) {
    lines.push('_Nenhum evento registrado._');
  } else {
    for (const event of visibleEvents) {
      const time = formatEventTime(event.createdAt);
      const privateTag =
        includePrivate && event.visibility === 'gm_only' ? ' `[Mestre]`' : '';
      const details = formatEventDetails(event);
      lines.push(`- \`${time}\`${privateTag} **${event.actorName}**: ${details}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}
