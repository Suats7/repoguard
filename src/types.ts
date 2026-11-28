export interface ParsedRepoRef {
  owner: string;
  repo: string;
  fullName: string;
}

export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetAt: number;
}

export interface WorkflowRunSummary {
  name: string;
  status: string | null;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
}

export interface GitHubReleaseSummary {
  tagName: string;
  name: string | null;
  publishedAt: string;
  htmlUrl: string;
}

export interface GitHubRepoSnapshot {
  fullName: string;
  owner: string;
  repo: string;
  description: string | null;
  htmlUrl: string;
  homepage: string | null;
  defaultBranch: string;
  stars: number;
  forks: number;
  openIssues: number;
  watchers: number;
  licenseName: string | null;
  topics: string[];
  archived: boolean;
  pushedAt: string;
  createdAt: string;
  sizeKb: number;
  ownerAvatarUrl: string;
  visibility: string;
  treePaths: string[];
  treeTruncated: boolean;
  languages: Record<string, number>;
  readmeContent: string | null;
  packageJsonRaw: string | null;
  tsconfigRaw: string | null;
  gitignoreContent: string | null;
  workflowRuns: WorkflowRunSummary[];
  latestRelease: GitHubReleaseSummary | null;
  branchRulesCount: number | null;
  fetchedAt: string;
  fromCache: boolean;
}

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface AuditCheck {
  id: string;
  title: string;
  status: CheckStatus;
  points: number;
  maxPoints: number;
  evidence: string;
  recommendation?: string;
}

export type CategoryId = 'security' | 'cicd' | 'quality' | 'docs';

export interface CategoryScore {
  id: CategoryId;
  label: string;
  score: number;
  maxScore: number;
  checks: AuditCheck[];
}

export type AuditGrade = 'A+' | 'A' | 'B' | 'C' | 'D';

export interface LegacyPackageWarning {
  name: string;
  replacement: string;
}

export interface RepoAuditReport {
  snapshot: GitHubRepoSnapshot;
  totalScore: number;
  grade: AuditGrade;
  categories: CategoryScore[];
  criticalAlerts: string[];
  topPriorities: string[];
  detectedStack: string[];
  legacyPackages: LegacyPackageWarning[];
}

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-argon'
  | 'gemini-3.5-flash-lite';

export interface RepoGuardSettings {
  githubToken: string;
  geminiApiKey: string;
  geminiModel: GeminiModelId;
}

export type ColorSchemePreference = 'system' | 'light' | 'dark';
