import { Suspense, lazy } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderGit2,
  GitFork,
  Globe,
  RefreshCw,
  ShieldAlert,
  Star,
  XCircle,
} from 'lucide-react';
import type {
  AuditCheck,
  RepoAuditReport,
  RepoGuardSettings,
} from '../types.ts';
import { exportReportMarkdown } from '../services/auditEngine.ts';
import { ScoreGauge } from './ScoreGauge.tsx';
import { CategoryRadar } from './CategoryRadar.tsx';

const AiBriefPanel = lazy(() => import('./AiBriefPanel.tsx'));

interface AuditReportViewProps {
  report: RepoAuditReport;
  settings: RepoGuardSettings;
  onRescan: () => void;
  onOpenSettings: () => void;
  isLoading: boolean;
}

const LANG_COLORS = [
  '#3178c6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#64748b',
];

function StatusIcon({ status }: { status: AuditCheck['status'] }) {
  if (status === 'pass') {
    return (
      <CheckCircle2
        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]"
        aria-hidden="true"
      />
    );
  }
  if (status === 'warn') {
    return (
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]"
        aria-hidden="true"
      />
    );
  }
  return (
    <XCircle
      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]"
      aria-hidden="true"
    />
  );
}

function formatDaysAgo(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'bugün';
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (days === 0) return 'bugün';
  if (days === 1) return 'dün';
  return `${days} gün önce`;
}

export function AuditReportView({
  report,
  settings,
  onRescan,
  onOpenSettings,
  isLoading,
}: AuditReportViewProps) {
  const {
    snapshot,
    totalScore,
    grade,
    categories,
    criticalAlerts,
    topPriorities,
    detectedStack,
  } = report;

  const totalLangBytes = Object.values(snapshot.languages).reduce(
    (sum, v) => sum + v,
    0
  );
  const languageShares = Object.entries(snapshot.languages)
    .slice(0, 6)
    .map(([lang, bytes], idx) => ({
      lang,
      percent: totalLangBytes > 0 ? Math.round((bytes / totalLangBytes) * 1000) / 10 : 0,
      color: LANG_COLORS[idx % LANG_COLORS.length],
    }));

  const handleDownloadMarkdown = () => {
    const md = exportReportMarkdown(report);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `repoguard-${snapshot.owner}-${snapshot.repo}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Hero Metadata Header */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <img
              src={snapshot.ownerAvatarUrl}
              alt={`${snapshot.owner} avatarı`}
              className="h-14 w-14 rounded-xl border border-[var(--border-default)] object-cover"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={snapshot.htmlUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 text-lg font-bold text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  {snapshot.fullName}
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  {snapshot.defaultBranch}
                </span>
                {snapshot.fromCache && (
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                    Önbellek (5 dk)
                  </span>
                )}
              </div>

              <p className="text-sm text-[var(--text-secondary)]">
                {snapshot.description || 'Bu depo için henüz açıklama girilmemiş.'}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  {snapshot.stars.toLocaleString('tr-TR')} yıldız
                </span>
                <span className="inline-flex items-center gap-1">
                  <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
                  {snapshot.forks.toLocaleString('tr-TR')} fork
                </span>
                <span className="inline-flex items-center gap-1">
                  <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {snapshot.treePaths.length} dosya
                </span>
                <span>Lisans: {snapshot.licenseName ?? 'Yok'}</span>
                <span>Son push: {formatDaysAgo(snapshot.pushedAt)}</span>
                {snapshot.homepage && (
                  <a
                    href={snapshot.homepage}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    Canlı Demo
                  </a>
                )}
              </div>

              {detectedStack.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {detectedStack.map((item) => (
                    <span
                      key={item}
                      className="rounded-md border border-[var(--border-muted)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRescan}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Yeniden Tara
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Markdown İndir (.md)
            </button>
          </div>
        </div>
      </section>

      {/* Critical Security Alert Banner */}
      {criticalAlerts.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="font-bold">Kritik Güvenlik Uyarısı — Genel Not B ile Sınırlandı</h2>
            <ul className="list-disc pl-5 text-xs">
              {criticalAlerts.map((alert) => (
                <li key={alert}>{alert}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Visual Score + Radar + Priorities Summary */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 lg:col-span-3">
          <ScoreGauge score={totalScore} grade={grade} />
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 lg:col-span-4">
          <CategoryRadar categories={categories} />
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
          {/* Language Bar */}
          <div className="space-y-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Dil Dağılımı
            </h2>
            {languageShares.length > 0 ? (
              <>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  {languageShares.map((item) => (
                    <div
                      key={item.lang}
                      style={{
                        width: `${Math.max(item.percent, 2)}%`,
                        backgroundColor: item.color,
                      }}
                      title={`${item.lang}: %${item.percent}`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                  {languageShares.map((item) => (
                    <span key={item.lang} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium text-[var(--text-primary)]">
                        {item.lang}
                      </span>
                      <span>%{item.percent}</span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                GitHub dil istatistiği bulunamadı.
              </p>
            )}
          </div>

          {/* Top Actionable Priorities */}
          <div className="space-y-2 border-t border-[var(--border-muted)] pt-3">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Skoru Yükseltecek İlk Adımlar
            </h2>
            {topPriorities.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                {topPriorities.map((item, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg bg-[var(--success-soft)] px-3 py-2 text-xs font-medium text-[var(--success)]">
                Tebrikler! Tüm otomatik kontroller tam puanla geçti.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 2x2 Detailed Category Cards */}
      <section className="grid gap-6 md:grid-cols-2">
        {categories.map((category) => {
          const pct = Math.round((category.score / category.maxScore) * 100);
          return (
            <article
              key={category.id}
              className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"
            >
              <div className="mb-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {category.label}
                  </h2>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-primary)]">
                    {category.score} / {category.maxScore}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <ul className="space-y-3">
                {category.checks.map((check) => (
                  <li
                    key={check.id}
                    className="rounded-xl border border-[var(--border-muted)] bg-[var(--bg-subtle)] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <StatusIcon status={check.status} />
                        <div>
                          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                            {check.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {check.evidence}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                        {check.points}/{check.maxPoints}p
                      </span>
                    </div>

                    {check.recommendation && (
                      <p className="mt-2 border-t border-[var(--border-muted)] pt-1.5 text-[11px] font-medium text-[var(--accent)]">
                        Öneri: {check.recommendation}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </section>

      {/* Lazy-Loaded Optional Gemini AI Interview Brief */}
      <Suspense
        fallback={
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--text-secondary)]">
            AI Brifing modülü yükleniyor...
          </div>
        }
      >
        <AiBriefPanel
          report={report}
          settings={settings}
          onOpenSettings={onOpenSettings}
        />
      </Suspense>
    </div>
  );
}
