'use client';

import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { ApiClientError } from '@/lib/api';
import type { MarkdownWarning } from '@/lib/types';

interface ImportMarkdownModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (markdown: string) => Promise<MarkdownWarning[]>;
}

export function ImportMarkdownModal({
  open,
  onClose,
  onImport,
}: ImportMarkdownModalProps) {
  const [markdown, setMarkdown] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultWarnings, setResultWarnings] = useState<MarkdownWarning[] | null>(
    null,
  );

  if (!open) {
    return null;
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      const content = await file.text();
      setMarkdown(content);
      setError(null);
      setResultWarnings(null);
    } catch {
      setError('Não foi possível ler o ficheiro selecionado.');
    } finally {
      event.target.value = '';
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!markdown.trim()) {
      setError('Cole ou carregue um conteúdo Markdown antes de importar.');
      return;
    }

    setLoading(true);
    setError(null);
    setResultWarnings(null);
    try {
      const warnings = await onImport(markdown);
      if (warnings.length === 0) {
        setMarkdown('');
        onClose();
      } else {
        setResultWarnings(warnings);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Erro ao importar Markdown.',
      );
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setError(null);
    setResultWarnings(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-md-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-graphite p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-cyan-400" />
            <h3 id="import-md-title" className="text-base font-semibold text-white">
              Importar Roteiro Markdown (.md)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Fechar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-slate-400">
          As novas cenas e relógios são adicionados à sala em tempo real. Linhas
          malformadas não interrompem a importação — o servidor devolve avisos
          estruturados para revisão.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              Conteúdo Markdown
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-surface px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-white">
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              Carregar ficheiro .md
              <input
                type="file"
                accept=".md,.markdown,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            rows={10}
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder={`## Cenas\n- [infiltration] Subestação | audio: https://exemplo.com/hum.mp3 | notas: Guarda patrulha a cada 3 min\n- [escape] Ponte Levadiça\n\n## Relógios\n- [6] Destravar Comporta (public)\n- [4] Emboscada Silenciosa (oculto)`}
            className="w-full rounded-xl border border-white/10 bg-obsidian p-3.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/60 focus:outline-none"
          />

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {resultWarnings && (
            <div className="space-y-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Importação concluída com {resultWarnings.length} aviso(s):
              </div>
              <ul className="space-y-1 pl-5">
                {resultWarnings.map((w, idx) => (
                  <li
                    key={`${w.line}-${w.code}-${idx}`}
                    className="flex items-start gap-1.5 text-amber-200/95"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>
                      <strong className="font-mono">L{w.line}</strong> — {w.message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-white/10 bg-surface px-4 py-2 text-xs font-medium text-slate-300 hover:bg-panel hover:text-white"
            >
              {resultWarnings ? 'Concluir' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={loading || !markdown.trim()}
              className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'A importar...' : 'Importar para a Sala'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
