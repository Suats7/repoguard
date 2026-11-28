import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  KeyRound,
  Loader2,
  Trophy,
} from 'lucide-react';
import type {
  RateLimitInfo,
  RepoAuditReport,
  RepoGuardSettings,
} from '../types.ts';
import {
  GitHubApiError,
  fetchRepoSnapshot,
  parseRepoInput,
} from '../services/githubService.ts';
import { evaluateRepository } from '../services/auditEngine.ts';
import { ScoreGauge } from './ScoreGauge.tsx';

interface CompareViewProps {
  settings: RepoGuardSettings;
  onRateLimit: (info: RateLimitInfo) => void;
  onOpenSettings: () => void;
}

const COMPARE_PRESETS: Array<{ label: string; a: string; b: string }> = [
  { label: 'Suats7/sanal-ofis vs vitejs/vite', a: 'Suats7/sanal-ofis', b: 'vitejs/vite' },
  {
    label: 'Suats7/repoguard vs Suats7/sanal-ofis',
    a: 'Suats7/repoguard',
    b: 'Suats7/sanal-ofis',
  },
];

export default function CompareView({
  settings,
  onRateLimit,
  onOpenSettings,
}: CompareViewProps) {
  const [repoAInput, setRepoAInput] = useState('Suats7/sanal-ofis');
  const [repoBInput, setRepoBInput] = useState('vitejs/vite');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; isRateLimit?: boolean } | null>(
    null
  );
  const [pair, setPair] = useState<{ left: RepoAuditReport; right: RepoAuditReport } | null>(
    null
  );

  const runCompare = async (rawA: string, rawB: string) => {
    const refA = parseRepoInput(rawA);
    const refB = parseRepoInput(rawB);

    if (!refA || !refB) {
      setError({
        message: 'Her iki alan için geçerli bir `owner/repo` veya GitHub URL gir.',
      });
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [snapA, snapB] = await Promise.all([
        fetchRepoSnapshot(refA, {
          token: settings.githubToken,
          onRateLimit,
        }),
        fetchRepoSnapshot(refB, {
          token: settings.githubToken,
          onRateLimit,
        }),
      ]);

      setPair({
        left: evaluateRepository(snapA),
        right: evaluateRepository(snapB),
      });
    } catch (err) {
      if (err instanceof GitHubApiError) {
        setError({ message: err.message, isRateLimit: err.isRateLimit });
      } else {
        setError({
          message:
            err instanceof Error
              ? err.message
              : 'Karşılaştırma sırasında beklenmeyen bir hata oluştu.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCompare(repoAInput, repoBInput);
  };

  const diff = pair ? pair.left.totalScore - pair.right.totalScore : 0;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <ArrowLeftRight className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            İki Depoyu Yan Yana Karşılaştır
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <div>
            <label
              htmlFor="compare-repo-a"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              1. Depo (Sol)
            </label>
            <input
              id="compare-repo-a"
              type="text"
              value={repoAInput}
              onChange={(e) => setRepoAInput(e.target.value)}
              placeholder="owner/repo"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="compare-repo-b"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              2. Depo (Sağ)
            </label>
            <input
              id="compare-repo-b"
              type="text"
              value={repoBInput}
              onChange={(e) => setRepoBInput(e.target.value)}
              placeholder="owner/repo"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer md:w-auto"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Taranıyor...
                </>
              ) : (
                'Karşılaştır'
              )}
            </button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--text-muted)]">Hızlı karşılaştırma:</span>
          {COMPARE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setRepoAInput(preset.a);
                setRepoBInput(preset.b);
                void runCompare(preset.a, preset.b);
              }}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{error.message}</span>
          </div>
          {error.isRateLimit && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              GitHub Token Ekle
            </button>
          )}
        </div>
      )}

      {pair && (
        <div className="space-y-6">
          {/* Winner Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-amber-400" aria-hidden="true" />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {diff === 0
                  ? 'İki depo da aynı genel sağlık skoruna sahip!'
                  : `${diff > 0 ? pair.left.snapshot.fullName : pair.right.snapshot.fullName} +${Math.abs(diff)} puan önde`}
              </span>
            </div>
            <span className="text-xs text-[var(--text-secondary)]">
              {pair.left.totalScore} vs {pair.right.totalScore} / 100
            </span>
          </div>

          {/* Side-by-side Score Cards */}
          <div className="grid gap-6 md:grid-cols-2">
            {[pair.left, pair.right].map((item, idx) => (
              <article
                key={`${item.snapshot.fullName}-${idx}`}
                className="flex flex-col items-center gap-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-center"
              >
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {item.snapshot.fullName}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {item.snapshot.description || 'Açıklama yok'}
                  </p>
                </div>

                <ScoreGauge score={item.totalScore} grade={item.grade} size={136} />

                <div className="flex flex-wrap justify-center gap-1.5">
                  {item.detectedStack.slice(0, 6).map((tech) => (
                    <span
                      key={tech}
                      className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>

          {/* Category Comparison Bars */}
          <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6">
            <h3 className="mb-4 text-base font-bold text-[var(--text-primary)]">
              Kategori Bazlı Karşılaştırma
            </h3>
            <div className="space-y-4">
              {pair.left.categories.map((leftCat, index) => {
                const rightCat = pair.right.categories[index];
                if (!rightCat) return null;
                const catDiff = leftCat.score - rightCat.score;
                const leftPct = Math.round((leftCat.score / leftCat.maxScore) * 100);
                const rightPct = Math.round((rightCat.score / rightCat.maxScore) * 100);

                return (
                  <div
                    key={leftCat.id}
                    className="space-y-2 rounded-xl border border-[var(--border-muted)] bg-[var(--bg-subtle)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[var(--text-primary)]">
                        {leftCat.label}
                      </span>
                      <div className="flex items-center gap-3 font-mono">
                        <span>
                          {pair.left.snapshot.repo}:{' '}
                          <strong>
                            {leftCat.score}/{leftCat.maxScore}
                          </strong>
                        </span>
                        <span>
                          {pair.right.snapshot.repo}:{' '}
                          <strong>
                            {rightCat.score}/{rightCat.maxScore}
                          </strong>
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            catDiff > 0
                              ? 'bg-[var(--success-soft)] text-[var(--success)]'
                              : catDiff < 0
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                          }`}
                        >
                          {catDiff === 0
                            ? 'Eşit'
                            : catDiff > 0
                              ? `Sol +${catDiff}`
                              : `Sağ +${Math.abs(catDiff)}`}
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--success)]"
                          style={{ width: `${leftPct}%` }}
                        />
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${rightPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
