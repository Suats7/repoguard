import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, KeyRound, Loader2, Sparkles } from 'lucide-react';
import type { RepoAuditReport, RepoGuardSettings } from '../types.ts';
import { generateInterviewBrief } from '../services/aiInterviewService.ts';

interface AiBriefPanelProps {
  report: RepoAuditReport;
  settings: RepoGuardSettings;
  onOpenSettings: () => void;
}

export default function AiBriefPanel({
  report,
  settings,
  onOpenSettings,
}: AiBriefPanelProps) {
  const [loading, setLoading] = useState(false);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const hasApiKey = Boolean(settings.geminiApiKey.trim());

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await generateInterviewBrief(report, settings);
      setMarkdown(result.markdown);
      setUsedModel(result.usedModel);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Brifing üretilirken hata oluştu.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!markdown) return;
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Gemini Teknik Mülakat Savunma Brifingi
            </h2>
            <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
              {usedModel ?? settings.geminiModel}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Depodaki gerçek bulgulara dayalı 30 saniyelik mimari konuşması, olası 3 zor
            mülakat sorusu ve skoru yükseltecek ilk 3 PR önerisi üretir.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {markdown && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--text-muted)] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
                  Kopyalandı
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Kopyala
                </>
              )}
            </button>
          )}

          {hasApiKey ? (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Analiz Üretiliyor...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {markdown ? 'Yeniden Üret' : 'Brifing Üret'}
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Gemini Anahtarı Ekle
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[var(--danger)] bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      {!hasApiKey && !markdown && (
        <p className="mt-4 rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)] p-4 text-xs text-[var(--text-secondary)]">
          Bu özellik isteğe bağlıdır. Ücretsiz Gemini API anahtarını tarayıcı ayarlarına
          eklediğinde <code className="rounded px-1">@google/genai</code> Interactions API (
          <code className="rounded px-1">store: false</code>) üzerinden doğrudan
          tarayıcından analiz üretilir.
        </p>
      )}

      {markdown && (
        <div className="markdown-brief mt-5 border-t border-[var(--border-muted)] pt-4">
          <Markdown remarkPlugins={[remarkGfm]}>{markdown}</Markdown>
        </div>
      )}
    </section>
  );
}
