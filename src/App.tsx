import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckSquare,
  FileCode2,
  GitBranch,
  KeyRound,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type {
  RateLimitInfo,
  RepoAuditReport,
  RepoGuardSettings,
} from './types.ts';
import {
  GitHubApiError,
  fetchRepoSnapshot,
  parseRepoInput,
} from './services/githubService.ts';
import { evaluateRepository } from './services/auditEngine.ts';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { SettingsDialog } from './components/SettingsDialog.tsx';
import { AuditReportView } from './components/AuditReportView.tsx';

const CompareView = lazy(() => import('./components/CompareView.tsx'));

const SETTINGS_STORAGE_KEY = 'repoguard_settings_v1';
const HISTORY_STORAGE_KEY = 'repoguard_history_v1';

const DEFAULT_SETTINGS: RepoGuardSettings = {
  githubToken: '',
  geminiApiKey: '',
  geminiModel: 'gemini-4-hydrogen',
};

const SAMPLE_REPOS = [
  'Suats7/sanal-ofis',
  'vitejs/vite',
  'facebook/react',
  'tailwindlabs/tailwindcss',
];

function loadSettings(): RepoGuardSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<RepoGuardSettings>;
    return {
      githubToken: typeof parsed.githubToken === 'string' ? parsed.githubToken : '',
      geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey : '',
      geminiModel:
        parsed.geminiModel === 'gemini-4-argon' ||
        parsed.geminiModel === 'gemini-3.5-flash-lite'
          ? parsed.geminiModel
          : 'gemini-4-hydrogen',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function App() {
  const [mode, setMode] = useState<'single' | 'compare'>('single');
  const [repoInput, setRepoInput] = useState('Suats7/sanal-ofis');
  const [settings, setSettings] = useState<RepoGuardSettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [history, setHistory] = useState<string[]>(loadHistory);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<RepoAuditReport | null>(null);
  const [error, setError] = useState<{ message: string; isRateLimit?: boolean } | null>(
    null
  );

  // Sync settings storage cleanly
  const handleSaveSettings = (next: RepoGuardSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage failures
    }
  }, [history]);

  const runAudit = async (rawTarget: string, forceRefresh = false) => {
    const parsed = parseRepoInput(rawTarget);
    if (!parsed) {
      setError({
        message:
          'Geçerli bir GitHub deposu gir (ör. Suats7/sanal-ofis veya https://github.com/owner/repo).',
      });
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const snapshot = await fetchRepoSnapshot(parsed, {
        token: settings.githubToken,
        forceRefresh,
        onRateLimit: setRateLimit,
      });
      const evaluated = evaluateRepository(snapshot);
      setReport(evaluated);
      setRepoInput(snapshot.fullName);
      setHistory((prev) =>
        [snapshot.fullName, ...prev.filter((r) => r !== snapshot.fullName)].slice(0, 5)
      );
    } catch (err) {
      if (err instanceof GitHubApiError) {
        setError({ message: err.message, isRateLimit: err.isRateLimit });
      } else {
        setError({
          message:
            err instanceof Error
              ? err.message
              : 'Depo taranırken beklenmeyen bir hata oluştu.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runAudit(repoInput, false);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-default)] bg-[color-mix(in_oklab,var(--bg-surface)_88%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-[var(--text-primary)]">
                RepoGuard
              </span>
              <span className="hidden text-[11px] text-[var(--text-secondary)] sm:block">
                GitHub Güvenlik, CI/CD &amp; Mimari Denetçisi
              </span>
            </div>
          </div>

          {/* Mode Tabs */}
          <nav
            aria-label="Görünüm modu"
            className="flex items-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1"
          >
            <button
              type="button"
              onClick={() => setMode('single')}
              aria-pressed={mode === 'single'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'single'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Tekil Denetim
            </button>
            <button
              type="button"
              onClick={() => setMode('compare')}
              aria-pressed={mode === 'compare'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'compare'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              Karşılaştır
            </button>
          </nav>

          {/* Actions: Rate Limit + ThemeToggle + Settings */}
          <div className="flex items-center gap-2">
            {rateLimit && (
              <span
                title="Kalan GitHub REST API istek kotası"
                className="hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-secondary)] md:inline-block"
              >
                API: {rateLimit.remaining}/{rateLimit.limit}
              </span>
            )}

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Settings className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              <span>Ayarlar</span>
              {(settings.githubToken || settings.geminiApiKey) && (
                <span
                  aria-label="Anahtar kayıtlı"
                  className="h-2 w-2 rounded-full bg-[var(--success)]"
                />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="hero-grid-bg mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {mode === 'single' ? (
          <div className="space-y-7">
            {/* Hero Search Card */}
            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-xs sm:p-7">
              <div className="max-w-3xl space-y-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                  GitHub Depolarını Saniyeler İçinde Denetle
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  Güvenlik &amp; sır hijyeni, GitHub Actions CI/CD sağlığı, modern stack &amp;
                  test altyapısı ve dokümantasyon kalitesi olmak üzere 4 kategoride 0–100
                  deterministik mühendislik skoru hesaplar.
                </p>
              </div>

              <form
                onSubmit={handleSubmit}
                className="mt-5 flex flex-col gap-3 sm:flex-row"
              >
                <div className="relative flex-1">
                  <label htmlFor="repo-search-input" className="sr-only">
                    GitHub deposu (owner/repo veya tam URL)
                  </label>
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    id="repo-search-input"
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="owner/repo veya https://github.com/owner/repo"
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-3 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-[46px] items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {loading ? 'Taranıyor...' : 'Denetle'}
                </button>
              </form>

              {/* Presets + Recent History */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  Örnekler:
                </span>
                {SAMPLE_REPOS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setRepoInput(sample);
                      void runAudit(sample, false);
                    }}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}

                {history.length > 0 && (
                  <>
                    <span className="ml-1 text-xs font-medium text-[var(--text-muted)]">
                      Son:
                    </span>
                    {history.map((item) => (
                      <button
                        key={`hist-${item}`}
                        type="button"
                        onClick={() => {
                          setRepoInput(item);
                          void runAudit(item, false);
                        }}
                        className="rounded-lg border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {item}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </section>

            {/* Error Alert */}
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{error.message}</span>
                </div>
                {error.isRateLimit && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    Ayarlar&apos;dan GitHub Token Ekle
                  </button>
                )}
              </div>
            )}

            {/* Loading Skeleton */}
            {loading && !report && (
              <div
                aria-live="polite"
                className="grid gap-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:grid-cols-2"
              >
                <div className="h-28 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
                <div className="h-28 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
                <div className="h-28 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
                <div className="h-28 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
              </div>
            )}

            {/* Report or Initial Empty Feature Cards */}
            {report ? (
              <AuditReportView
                report={report}
                settings={settings}
                onRescan={() => void runAudit(report.snapshot.fullName, true)}
                onOpenSettings={() => setSettingsOpen(true)}
                isLoading={loading}
              />
            ) : (
              !loading && (
                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      icon: ShieldCheck,
                      title: 'Güvenlik & Sır Tarama',
                      desc: 'Commitlenmiş .env, özel anahtarlar, .gitignore kuralları, CODEOWNERS ve branch korumasını denetler.',
                    },
                    {
                      icon: Workflow,
                      title: 'CI/CD & Sürüm Sağlığı',
                      desc: 'GitHub Actions akışlarını, son koşum durumunu, Dependabot ve Release disiplinini kontrol eder.',
                    },
                    {
                      icon: FileCode2,
                      title: 'Modern Stack & Test',
                      desc: 'TypeScript strict modu, otomatik test dosyaları ve kullanımdan kalkmış eski paketleri tespit eder.',
                    },
                    {
                      icon: Sparkles,
                      title: 'AI Mülakat Savunması',
                      desc: 'Opsiyonel Gemini 4 API ile projeye özel teknik mülakat soruları ve ilk 3 PR aksiyonunu üretir.',
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    return (
                      <article
                        key={card.title}
                        className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
                      >
                        <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <h2 className="text-sm font-bold text-[var(--text-primary)]">
                          {card.title}
                        </h2>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {card.desc}
                        </p>
                      </article>
                    );
                  })}
                </section>
              )
            )}
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]">
                Karşılaştırma ekranı yükleniyor...
              </div>
            }
          >
            <CompareView
              settings={settings}
              onRateLimit={setRateLimit}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </Suspense>
        )}
      </main>

      <footer className="mt-10 border-t border-[var(--border-muted)] py-6 text-center text-xs text-[var(--text-secondary)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            RepoGuard — Tüm tarama ve anahtarlar tarayıcında çalışır.
          </span>
          <a
            href="https://github.com/Suats7/repoguard"
            target="_blank"
            rel="noreferrer noopener"
            className="font-medium text-[var(--accent)] hover:underline"
          >
            github.com/Suats7/repoguard
          </a>
        </div>
      </footer>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
      />
    </div>
  );
}

export default App;
