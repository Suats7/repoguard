import { describe, expect, it } from 'vitest';
import type { GitHubRepoSnapshot } from '../types.ts';
import { evaluateRepository, exportReportMarkdown } from './auditEngine.ts';

function makeSnapshot(
  overrides: Partial<GitHubRepoSnapshot> = {}
): GitHubRepoSnapshot {
  return {
    fullName: 'Suats7/example-repo',
    owner: 'Suats7',
    repo: 'example-repo',
    description: 'Modern engineering repo example',
    htmlUrl: 'https://github.com/Suats7/example-repo',
    homepage: 'https://suats7.github.io/example-repo/',
    defaultBranch: 'main',
    stars: 42,
    forks: 5,
    openIssues: 1,
    watchers: 10,
    licenseName: 'MIT',
    topics: ['react', 'typescript', 'vite'],
    archived: false,
    pushedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    sizeKb: 1200,
    ownerAvatarUrl: 'https://avatars.githubusercontent.com/u/140395122?v=4',
    visibility: 'public',
    treePaths: [
      '.gitignore',
      '.github/CODEOWNERS',
      '.github/dependabot.yml',
      '.github/workflows/ci.yml',
      'README.md',
      'package.json',
      'tsconfig.app.json',
      'src/App.tsx',
      'src/services/core.test.ts',
    ],
    treeTruncated: false,
    languages: { TypeScript: 48000, CSS: 4000 },
    readmeContent: [
      '# Example Repo',
      '',
      'A'.repeat(650),
      '',
      '## Kurulum',
      '```bash',
      'npm install && npm test',
      '```',
      '',
      '```mermaid',
      'graph TD; A-->B;',
      '```',
    ].join('\n'),
    packageJsonRaw: JSON.stringify({
      scripts: { build: 'vite build', test: 'vitest run' },
      dependencies: { react: '^19.3.1', '@google/genai': '^3.6.1' },
      devDependencies: { vite: '^8.3.8', vitest: '^5.1.2', typescript: '^7.0.2' },
    }),
    tsconfigRaw: JSON.stringify({
      compilerOptions: { strict: true },
    }),
    gitignoreContent: 'node_modules\ndist\n.env\n.env.*\n',
    workflowRuns: [
      {
        name: 'CI',
        status: 'completed',
        conclusion: 'success',
        htmlUrl: 'https://github.com/Suats7/example-repo/actions/runs/1',
        createdAt: new Date().toISOString(),
      },
    ],
    latestRelease: {
      tagName: 'v1.0.0',
      name: 'v1.0.0',
      publishedAt: new Date().toISOString(),
      htmlUrl: 'https://github.com/Suats7/example-repo/releases/tag/v1.0.0',
    },
    branchRulesCount: 2,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
    ...overrides,
  };
}

describe('auditEngine', () => {
  it('awards A+ (100/100) for a fully hardened modern repository', () => {
    const report = evaluateRepository(makeSnapshot());
    expect(report.totalScore).toBe(100);
    expect(report.grade).toBe('A+');
    expect(report.criticalAlerts).toHaveLength(0);
    expect(report.legacyPackages).toHaveLength(0);
    expect(report.detectedStack).toContain('React');
    expect(report.detectedStack).toContain('Vitest');
  });

  it('ignores .env.example safely but flags committed .env leaks and caps grade at B', () => {
    const safeReport = evaluateRepository(
      makeSnapshot({
        treePaths: [...makeSnapshot().treePaths, '.env.example'],
      })
    );
    expect(safeReport.criticalAlerts).toHaveLength(0);
    expect(safeReport.grade).toBe('A+');

    const leakedReport = evaluateRepository(
      makeSnapshot({
        treePaths: [...makeSnapshot().treePaths, '.env', 'certs/private.key'],
      })
    );
    expect(leakedReport.criticalAlerts.length).toBeGreaterThan(0);
    expect(leakedReport.totalScore).toBe(90);
    expect(leakedReport.grade).toBe('B');
  });

  it('detects legacy deprecated packages with modern replacement suggestions', () => {
    const report = evaluateRepository(
      makeSnapshot({
        packageJsonRaw: JSON.stringify({
          scripts: { start: 'react-scripts start' },
          dependencies: {
            '@google/generative-ai': '^0.21.0',
            moment: '^2.30.1',
          },
        }),
      })
    );
    expect(report.legacyPackages.map((p) => p.name)).toEqual([
      '@google/generative-ai',
      'moment',
    ]);
  });

  it('scores minimal empty repositories low and populates priorities', () => {
    const report = evaluateRepository(
      makeSnapshot({
        description: null,
        homepage: null,
        licenseName: null,
        topics: [],
        treePaths: ['index.js'],
        readmeContent: null,
        packageJsonRaw: null,
        tsconfigRaw: null,
        gitignoreContent: null,
        workflowRuns: [],
        latestRelease: null,
        branchRulesCount: 0,
      })
    );
    expect(report.totalScore).toBeLessThan(30);
    expect(report.grade).toBe('D');
    expect(report.topPriorities.length).toBeGreaterThanOrEqual(4);
  });

  it('exports a structured Turkish Markdown report', () => {
    const report = evaluateRepository(makeSnapshot());
    const md = exportReportMarkdown(report);
    expect(md).toContain('# RepoGuard Denetim Raporu — Suats7/example-repo');
    expect(md).toContain('**100 / 100**');
    expect(md).toContain('| Güvenlik & Sır Hijyeni | 25 / 25 |');
  });
});
