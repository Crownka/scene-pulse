'use client';

import {
  Clapperboard,
  ExternalLink,
  Lock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import { getMoodTheme } from '@/lib/mood';
import { isSafeHttpUrl } from '@/lib/sessionState';
import type { Scene, SceneMood } from '@/lib/types';

interface ActiveSceneCardProps {
  scene: Scene | null;
  currentMood: SceneMood;
  isGm: boolean;
}

export function ActiveSceneCard({
  scene,
  currentMood,
  isGm,
}: ActiveSceneCardProps) {
  const [showAudioPlayer, setShowAudioPlayer] = useState(false);
  const moodTheme = getMoodTheme(currentMood);
  const sceneMoodTheme = scene ? getMoodTheme(scene.mood) : moodTheme;
  const safeAudioUrl =
    scene && isSafeHttpUrl(scene.audioUrl) ? scene.audioUrl : null;

  return (
    <section
      className={`rounded-2xl border bg-graphite/95 p-5 transition-all duration-500 ${moodTheme.activeBorderClass}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            <Clapperboard className="h-3.5 w-3.5 text-slate-300" />
            Cena Ativa
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {scene ? scene.title : 'Sem cena ativa selecionada'}
          </h2>
          <p className="text-xs text-slate-400">
            {moodTheme.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-500 ${sceneMoodTheme.badgeClass}`}
          >
            <span
              className={`h-2 w-2 rounded-full ${sceneMoodTheme.dotClass}`}
            />
            {sceneMoodTheme.label}
          </span>

          {safeAudioUrl && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAudioPlayer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-white/30 hover:text-white"
              >
                {showAudioPlayer ? (
                  <VolumeX className="h-3.5 w-3.5 text-slate-300" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-cyan-300" />
                )}
                Áudio
              </button>
              <a
                href={safeAudioUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir faixa de áudio numa nova aba"
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface px-2 py-1 text-xs text-slate-300 transition hover:border-white/25 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>

      {safeAudioUrl && showAudioPlayer && (
        <div className="mt-4 rounded-xl border border-white/10 bg-obsidian/80 p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span className="truncate font-mono">{safeAudioUrl}</span>
          </div>
          <audio
            controls
            preload="none"
            src={safeAudioUrl}
            className="h-8 w-full"
          >
            O seu navegador não suporta reprodução de áudio embutida.
          </audio>
        </div>
      )}

      {/* Private GM Notes — NEVER rendered for Players */}
      {isGm && scene && (
        <div className="mt-4 rounded-xl border border-violet-400/30 bg-violet-950/25 p-4">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-violet-200 uppercase">
              <Lock className="h-3.5 w-3.5 text-violet-300" />
              Notas Privadas do Mestre
            </span>
            <span className="rounded border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-200">
              Invisível para Jogadores
            </span>
          </div>
          {scene.gmNotes && scene.gmNotes.trim().length > 0 ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-violet-100/95">
              {scene.gmNotes}
            </p>
          ) : (
            <p className="text-xs italic text-violet-300/70">
              Esta cena não possui notas privadas registadas.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
