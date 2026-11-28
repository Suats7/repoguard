import type {
  GitHubRepoSnapshot,
  ParsedRepoRef,
  RateLimitInfo,
  WorkflowRunSummary,
} from '../types.ts';

const GITHUB_API_BASE = 'https://api.github.com';
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_PREFIX = 'repoguard_snapshot_v1:';
const SLUG_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/;

interface CacheEntry {
  cachedAt: number;
  snapshot: GitHubRepoSnapshot;
}

const memoryCache = new Map<string, CacheEntry>();

export class GitHubApiError extends Error {
  status: number;
  isRateLimit: boolean;
  resetAt?: number;

  constructor(
    message: string,
    status: number,
    options?: { isRateLimit?: boolean; resetAt?: number }
  ) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.isRateLimit = Boolean(options?.isRateLimit);
    this.resetAt = options?.resetAt;
  }
}

export function parseRepoInput(raw: string): ParsedRepoRef | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let normalized = trimmed;

  // Support git@github.com:owner/repo.git
  if (normalized.startsWith('git@github.com:')) {
    normalized = normalized.slice('git@github.com:'.length);
  } else {
    normalized = normalized
      .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
      .replace(/^(www\.)?github\.com\//i, '');
  }

  // Drop query string and hash fragment
  normalized = normalized.split(/[?#]/, 1)[0] ?? '';
  normalized = normalized.replace(/^\/+|\/+$/g, '');

  const parts = normalized.split('/').filter(Boolean);
  if (parts.length < 2) {
    return null;
  }

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');

  if (
    !owner ||
    !repo ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..' ||
    owner.includes('..') ||
    repo.includes('..') ||
    !SLUG_SEGMENT_RE.test(owner) ||
    !SLUG_SEGMENT_RE.test(repo)
  ) {
    return null;
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
  };
}

function readCache(key: string): GitHubRepoSnapshot | null {
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.cachedAt < CACHE_TTL_MS) {
    return { ...mem.snapshot, fromCache: true };
  }

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(CACHE_PREFIX + key);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry;
        if (parsed && Date.now() - parsed.cachedAt < CACHE_TTL_MS) {
          memoryCache.set(key, parsed);
          return { ...parsed.snapshot, fromCache: true };
        }
        window.sessionStorage.removeItem(CACHE_PREFIX + key);
      }
    }
  } catch {
    // Ignore restricted storage environments
  }

  return null;
}

function writeCache(key: string, snapshot: GitHubRepoSnapshot): void {
  const entry: CacheEntry = {
    cachedAt: Date.now(),
    snapshot: { ...snapshot, fromCache: false },
  };
  memoryCache.set(key, entry);

  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
    }
  } catch {
    // Ignore quota exceeded or restricted storage
  }
}

function extractRateLimit(headers: Headers): RateLimitInfo | null {
  const remaining = Number(headers.get('X-RateLimit-Remaining'));
  const limit = Number(headers.get('X-RateLimit-Limit'));
  const resetAt = Number(headers.get('X-RateLimit-Reset'));

  if (Number.isFinite(remaining) && Number.isFinite(limit) && limit > 0) {
    return {
      remaining,
      limit,
      resetAt: Number.isFinite(resetAt) ? resetAt : 0,
    };
  }
  return null;
}

function formatResetTime(resetUnixSeconds?: number): string {
  if (!resetUnixSeconds) {
    return 'yakında';
  }
  try {
    return new Date(resetUnixSeconds * 1000).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'yakında';
  }
}

async function fetchGitHubJson<T>(
  path: string,
  options: {
    token?: string;
    onRateLimit?: (info: RateLimitInfo) => void;
    allowNotFound?: boolean;
    allowForbidden?: boolean;
  } = {}
): Promise<T | null> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  const trimmedToken = options.token?.trim();
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${GITHUB_API_BASE}${path}`, { headers });
  } catch {
    throw new GitHubApiError(
      'GitHub API sunucusuna ulaşılamadı. İnternet bağlantını kontrol edip yeniden dene.',
      0
    );
  }

  const rate = extractRateLimit(response.headers);
  if (rate && options.onRateLimit) {
    options.onRateLimit(rate);
  }

  if (response.status === 404 && options.allowNotFound) {
    return null;
  }

  const isRateLimit =
    response.status === 429 ||
    (response.status === 403 && rate !== null && rate.remaining === 0);

  if (response.status === 403 && !isRateLimit && options.allowForbidden) {
    return null;
  }

  if (!response.ok) {
    if (isRateLimit) {
      const resetText = formatResetTime(rate?.resetAt);
      throw new GitHubApiError(
        `GitHub API saatlik hız sınırına (${rate?.limit ?? 60} istek/saat) ulaşıldı. Sınır ${resetText} civarında yenilenecek veya Ayarlar'dan ücretsiz bir GitHub Token ekleyerek 5.000 istek/saat kotası açabilirsin.`,
        response.status,
        { isRateLimit: true, resetAt: rate?.resetAt }
      );
    }

    if (response.status === 404) {
      throw new GitHubApiError(
        "Depo bulunamadı veya gizli (private). Adresi kontrol et; gizli depolar için Ayarlar'dan GitHub Token tanımlayabilirsin.",
        404
      );
    }

    if (response.status === 401) {
      throw new GitHubApiError(
        "Ayarlar'da kayıtlı GitHub Token geçersiz veya süresi dolmuş görünüyor.",
        401
      );
    }

    throw new GitHubApiError(
      `GitHub API isteği başarısız oldu (HTTP ${response.status}).`,
      response.status
    );
  }

  return (await response.json()) as T;
}

function encodePathSegments(filePath: string): string {
  return filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function fetchRepoFileText(
  owner: string,
  repo: string,
  defaultBranch: string,
  filePath: string | undefined,
  token?: string
): Promise<string | null> {
  if (!filePath) {
    return null;
  }

  const encodedBranch = encodeURIComponent(defaultBranch);
  const encodedFile = encodePathSegments(filePath);
  const trimmedToken = token?.trim();

  try {
    // Public unauthenticated scans use raw.githubusercontent.com so REST API rate limit is preserved
    if (!trimmedToken) {
      const res = await fetch(
        `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodedBranch}/${encodedFile}`
      );
      if (res.ok) {
        const text = await res.text();
        return text.slice(0, 60_000);
      }
      return null;
    }

    const res = await fetch(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedFile}?ref=${encodedBranch}`,
      {
        headers: {
          Accept: 'application/vnd.github.raw+json',
          Authorization: `Bearer ${trimmedToken}`,
        },
      }
    );
    if (!res.ok) {
      return null;
    }
    const text = await res.text();
    return text.slice(0, 60_000);
  } catch {
    return null;
  }
}

interface RawRepoMeta {
  full_name: string;
  owner: { login: string; avatar_url: string };
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  default_branch: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  subscribers_count?: number;
  watchers_count: number;
  license: { spdx_id?: string | null; name?: string | null } | null;
  topics?: string[];
  archived: boolean;
  pushed_at: string;
  created_at: string;
  size: number;
  visibility?: string;
}

interface RawGitTree {
  truncated?: boolean;
  tree?: Array<{ path: string; type: string }>;
}

interface RawWorkflowRuns {
  workflow_runs?: Array<{
    name?: string | null;
    status?: string | null;
    conclusion?: string | null;
    html_url?: string;
    created_at?: string;
  }>;
}

interface RawRelease {
  tag_name: string;
  name: string | null;
  published_at: string;
  html_url: string;
}

export async function fetchRepoSnapshot(
  ref: ParsedRepoRef,
  options: {
    token?: string;
    forceRefresh?: boolean;
    onRateLimit?: (info: RateLimitInfo) => void;
  } = {}
): Promise<GitHubRepoSnapshot> {
  const token = options.token?.trim() || undefined;
  const cacheKey = `${ref.fullName.toLowerCase()}:${token ? 'auth' : 'anon'}`;

  if (!options.forceRefresh) {
    const cached = readCache(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const repoMeta = await fetchGitHubJson<RawRepoMeta>(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`,
    { token, onRateLimit: options.onRateLimit }
  );

  if (!repoMeta) {
    throw new GitHubApiError('Depo verisi alınamadı.', 404);
  }

  const owner = repoMeta.owner.login;
  const repo = repoMeta.name;
  const defaultBranch = repoMeta.default_branch || 'main';
  const baseRepoApi = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const [treeData, languagesData, runsData, releaseData, rulesData] = await Promise.all([
    fetchGitHubJson<RawGitTree>(
      `${baseRepoApi}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
      { token, onRateLimit: options.onRateLimit, allowNotFound: true }
    ),
    fetchGitHubJson<Record<string, number>>(`${baseRepoApi}/languages`, {
      token,
      onRateLimit: options.onRateLimit,
      allowNotFound: true,
    }),
    fetchGitHubJson<RawWorkflowRuns>(`${baseRepoApi}/actions/runs?per_page=5`, {
      token,
      onRateLimit: options.onRateLimit,
      allowNotFound: true,
      allowForbidden: true,
    }),
    fetchGitHubJson<RawRelease>(`${baseRepoApi}/releases/latest`, {
      token,
      onRateLimit: options.onRateLimit,
      allowNotFound: true,
    }),
    fetchGitHubJson<unknown[]>(
      `${baseRepoApi}/rules/branches/${encodeURIComponent(defaultBranch)}`,
      {
        token,
        onRateLimit: options.onRateLimit,
        allowNotFound: true,
        allowForbidden: true,
      }
    ),
  ]);

  const treePaths =
    treeData?.tree?.filter((item) => item.type === 'blob').map((item) => item.path) ?? [];

  const lowerToExact = new Map<string, string>();
  for (const p of treePaths) {
    lowerToExact.set(p.toLowerCase(), p);
  }

  const readmePath =
    lowerToExact.get('readme.md') ??
    lowerToExact.get('readme.mdx') ??
    lowerToExact.get('.github/readme.md');
  const packageJsonPath = lowerToExact.get('package.json');
  const gitignorePath = lowerToExact.get('.gitignore');
  const tsconfigAppPath = lowerToExact.get('tsconfig.app.json');
  const tsconfigRootPath = lowerToExact.get('tsconfig.json');

  const [readmeContent, packageJsonRaw, gitignoreContent, tsconfigAppRaw, tsconfigRootRaw] =
    await Promise.all([
      fetchRepoFileText(owner, repo, defaultBranch, readmePath, token),
      fetchRepoFileText(owner, repo, defaultBranch, packageJsonPath, token),
      fetchRepoFileText(owner, repo, defaultBranch, gitignorePath, token),
      fetchRepoFileText(owner, repo, defaultBranch, tsconfigAppPath, token),
      fetchRepoFileText(owner, repo, defaultBranch, tsconfigRootPath, token),
    ]);

  const tsconfigRaw = tsconfigAppRaw ?? tsconfigRootRaw;

  const workflowRuns: WorkflowRunSummary[] =
    runsData?.workflow_runs?.slice(0, 5).map((run) => ({
      name: run.name || 'Workflow',
      status: run.status ?? null,
      conclusion: run.conclusion ?? null,
      htmlUrl: run.html_url || `${repoMeta.html_url}/actions`,
      createdAt: run.created_at || '',
    })) ?? [];

  const licenseName =
    repoMeta.license?.spdx_id && repoMeta.license.spdx_id !== 'NOASSERTION'
      ? repoMeta.license.spdx_id
      : repoMeta.license?.name || null;

  const snapshot: GitHubRepoSnapshot = {
    fullName: repoMeta.full_name,
    owner,
    repo,
    description: repoMeta.description,
    htmlUrl: repoMeta.html_url,
    homepage: repoMeta.homepage?.trim() ? repoMeta.homepage.trim() : null,
    defaultBranch,
    stars: repoMeta.stargazers_count,
    forks: repoMeta.forks_count,
    openIssues: repoMeta.open_issues_count,
    watchers: repoMeta.subscribers_count ?? repoMeta.watchers_count,
    licenseName,
    topics: repoMeta.topics ?? [],
    archived: Boolean(repoMeta.archived),
    pushedAt: repoMeta.pushed_at,
    createdAt: repoMeta.created_at,
    sizeKb: repoMeta.size,
    ownerAvatarUrl: repoMeta.owner.avatar_url,
    visibility: repoMeta.visibility || 'public',
    treePaths,
    treeTruncated: Boolean(treeData?.truncated),
    languages: languagesData ?? {},
    readmeContent,
    packageJsonRaw,
    tsconfigRaw,
    gitignoreContent,
    workflowRuns,
    latestRelease: releaseData
      ? {
          tagName: releaseData.tag_name,
          name: releaseData.name,
          publishedAt: releaseData.published_at,
          htmlUrl: releaseData.html_url,
        }
      : null,
    branchRulesCount: Array.isArray(rulesData) ? rulesData.length : null,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
  };

  writeCache(cacheKey, snapshot);
  return snapshot;
}
