'use client';

import {
  FileUp,
  Film,
  Lock,
  Radio,
  Volume2,
} from 'lucide-react';
import { getMoodTheme, MOOD_ORDER } from '@/lib/mood';
import { isSafeHttpUrl } from '@/lib/sessionState';
import type { Scene, SceneMood } from '@/lib/types';

interface DirectorControlsProps {
  currentMood: SceneMood;
  activeSceneId: string | null;
  scenes: Scene[];
  onSetMood: (mood: SceneMood) => void;
  onActivateScene: (sceneId: string) => void;
  onOpenImportModal: () => void;
}

export function DirectorControls({
  currentMood,
  activeSceneId,
  scenes,
  onSetMood,
  onActivateScene,
  onOpenImportModal,
}: DirectorControlsProps) {
  const sortedScenes = [...scenes].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <section className="rounded-2xl border border-white/10 bg-graphite/95 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-amber-300" />
          <h2 className="text-sm font-semibold tracking-wider text-slate-100 uppercase">
            Controles de Direção
          </h2>
          <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 uppercase">
            Mestre
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenImportModal}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 transition hover:bg-cyan-500/25"
        >
          <FileUp className="h-3.5 w-3.5" />
          Importar Markdown (.md)
        </button>
      </div>

      {/* Mood Quick Selector */}
      <div className="mb-5">
        <p className="mb-2 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
          Clima da Sala em Tempo Real
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MOOD_ORDER.map((mood) => {
            const theme = getMoodTheme(mood);
            const active = currentMood === mood;
            return (
              <button
                key={mood}
                type="button"
                onClick={() => onSetMood(mood)}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all duration-300 ${
                  active
                    ? theme.buttonActiveClass
                    : 'border-white/10 bg-surface/80 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${theme.dotClass}`} />
                {theme.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scene Playlist */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
            <Film className="h-3.5 w-3.5" />
            Roteiro de Cenas ({sortedScenes.length})
          </p>
          <span className="text-[11px] text-slate-500">
            Clique para ativar cena e clima
          </span>
        </div>

        {sortedScenes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-surface/40 px-4 py-6 text-center text-xs text-slate-400">
            Nenhuma cena importada. Use &ldquo;Importar Markdown (.md)&rdquo; para carregar o seu roteiro.
          </div>
        ) : (
          <div className="space-y-2">
            {sortedScenes.map((scene, index) => {
              const isActive = scene.id === activeSceneId;
              const sceneTheme = getMoodTheme(scene.mood);
              const hasAudio = isSafeHttpUrl(scene.audioUrl);
              const hasNotes =
                typeof scene.gmNotes === 'string' &&
                scene.gmNotes.trim().length > 0;

              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => onActivateScene(scene.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    isActive
                      ? `${sceneTheme.activeBorderClass} bg-panel/90`
                      : 'border-white/10 bg-surface/70 hover:border-white/25 hover:bg-surface'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`truncate text-sm font-medium ${
                            isActive ? 'text-white' : 'text-slate-200'
                          }`}
                        >
                          {scene.title}
                        </span>
                        {isActive && (
                          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white uppercase">
                            Ativa
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {hasAudio && (
                      <Volume2
                        className="h-3.5 w-3.5 text-slate-400"
                        aria-label="Possui áudio"
                      />
                    )}
                    {hasNotes && (
                      <Lock
                        className="h-3.5 w-3.5 text-violet-300"
                        aria-label="Possui notas privadas do Mestre"
                      />
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${sceneTheme.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${sceneTheme.dotClass}`}
                      />
                      {sceneTheme.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
