import type {
  AuditCheck,
  AuditGrade,
  CategoryScore,
  CheckStatus,
  GitHubRepoSnapshot,
  LegacyPackageWarning,
  RepoAuditReport,
} from '../types.ts';

export const LEGACY_PACKAGE_MAP: Record<string, string> = {
  '@google/generative-ai': '@google/genai (v3+ Interactions API)',
  moment: 'Temporal API / date-fns / dayjs',
  request: 'Yerleşik fetch API / undici',
  'react-scripts': 'Vite 8+ (@vitejs/plugin-react)',
  tslint: 'ESLint 9+ / Biome',
  'node-sass': 'sass (Dart Sass)',
  enzyme: 'Testing Library + Vitest',
};

const SECRET_FILE_PATTERNS: RegExp[] = [
  /(^|\/)\.env($|\.(local|production|development|staging|secret)$)/i,
  /(^|\/)[^/]+\.(pem|key|p12|pfx)$/i,
  /(^|\/)(id_rsa|id_ed25519|id_dsa)$/i,
  /(^|\/)(credentials|service-account[^/]*|firebase-adminsdk[^/]*)\.json$/i,
];

const SAFE_ENV_TEMPLATE_RE = /\.(example|sample|template|dist|schema)$/i;
const TEST_FILE_RE =
  /(\.(test|spec)\.[jt]sx?$|^tests?\/|\/__tests__\/|_test\.go$|\/test_[^/]+\.py$|^test_[^/]+\.py$)/i;
const COMPILED_TYPED_LANGS = new Set(['Rust', 'Go', 'Java', 'C#', 'Kotlin', 'Swift']);
const MS_PER_DAY = 1000 * 60 * 60 * 24;

interface ParsedPackageJson {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function detectStrictTypeScript(raw: string | null): 'strict' | 'unconfirmed' | 'none' {
  if (!raw) {
    return 'none';
  }
  // Support JSON with comments/trailing commas lightly via regex fallback
  const parsed = safeParseJson<{ compilerOptions?: { strict?: boolean } }>(raw);
  if (parsed?.compilerOptions?.strict === true) {
    return 'strict';
  }
  if (/"strict"\s*:\s*true/.test(raw)) {
    return 'strict';
  }
  if (/"compilerOptions"\s*:/.test(raw)) {
    return 'unconfirmed';
  }
  return 'none';
}

function collectDetectedStack(
  snapshot: GitHubRepoSnapshot,
  pkg: ParsedPackageJson | null,
  lowerPaths: Set<string>
): string[] {
  const stack = new Set<string>();
  const allDeps = {
    ...(pkg?.dependencies ?? {}),
    ...(pkg?.devDependencies ?? {}),
  };

  if (allDeps.react) stack.add('React');
  if (allDeps.next) stack.add('Next.js');
  if (allDeps.vite) stack.add('Vite');
  if (allDeps.tailwindcss || allDeps['@tailwindcss/vite']) stack.add('Tailwind CSS');
  if (allDeps.typescript || snapshot.languages.TypeScript) stack.add('TypeScript');
  if (allDeps.vitest) stack.add('Vitest');
  if (allDeps.jest) stack.add('Jest');
  if (allDeps.playwright || allDeps['@playwright/test']) stack.add('Playwright');
  if (allDeps['@google/genai']) stack.add('@google/genai');
  if (allDeps.three || allDeps['@react-three/fiber']) stack.add('Three.js');

  for (const lang of Object.keys(snapshot.languages).slice(0, 4)) {
    stack.add(lang);
  }

  if (lowerPaths.has('dockerfile') || lowerPaths.has('docker-compose.yml')) {
    stack.add('Docker');
  }
  if (Array.from(lowerPaths).some((p) => p.startsWith('.github/workflows/'))) {
    stack.add('GitHub Actions');
  }

  return Array.from(stack).slice(0, 10);
}

function computeStatus(points: number, maxPoints: number, warnThreshold = 1): CheckStatus {
  if (points >= maxPoints) return 'pass';
  if (points >= warnThreshold) return 'warn';
  return 'fail';
}

export function evaluateRepository(snapshot: GitHubRepoSnapshot): RepoAuditReport {
  const lowerPathsList = snapshot.treePaths.map((p) => p.toLowerCase());
  const lowerPaths = new Set(lowerPathsList);
  const pkg = safeParseJson<ParsedPackageJson>(snapshot.packageJsonRaw);
  const allDeps: Record<string, string> = {
    ...(pkg?.dependencies ?? {}),
    ...(pkg?.devDependencies ?? {}),
  };

  const criticalAlerts: string[] = [];

  // ---------------------------------------------------------------------------
  // 1. SECURITY & SECRET HYGIENE (25 pts)
  // ---------------------------------------------------------------------------
  const leakedSecrets = snapshot.treePaths.filter((p) => {
    const fileName = p.split('/').pop() ?? '';
    if (SAFE_ENV_TEMPLATE_RE.test(fileName)) {
      return false;
    }
    return SECRET_FILE_PATTERNS.some((re) => re.test(p));
  });

  if (leakedSecrets.length > 0) {
    criticalAlerts.push(
      `Depo ağacında hassas sır/anahtar dosyası tespit edildi: ${leakedSecrets.slice(0, 3).join(', ')}`
    );
  }

  const secretCheck: AuditCheck = {
    id: 'secret-files',
    title: 'Hassas Dosya & Sır Taraması',
    status: leakedSecrets.length === 0 ? 'pass' : 'fail',
    points: leakedSecrets.length === 0 ? 10 : 0,
    maxPoints: 10,
    evidence:
      leakedSecrets.length === 0
        ? `Taranan ${snapshot.treePaths.length} dosyada .env / özel anahtar sızıntısı yok.`
        : `Kritik bulgu: ${leakedSecrets.slice(0, 4).join(', ')}`,
    recommendation:
      leakedSecrets.length > 0
        ? 'Sızan dosyaları hemen git geçmişinden temizle (git filter-repo) ve ilgili tüm anahtarları iptal edip yenile.'
        : undefined,
  };

  const hasGitignore = lowerPaths.has('.gitignore');
  const gitignoreLower = snapshot.gitignoreContent?.toLowerCase() ?? '';
  const hasIgnoreRules =
    gitignoreLower.includes('.env') ||
    gitignoreLower.includes('node_modules') ||
    gitignoreLower.includes('dist') ||
    gitignoreLower.includes('__pycache__') ||
    gitignoreLower.includes('target/');
  const gitignorePoints = (hasGitignore ? 3 : 0) + (hasIgnoreRules ? 3 : 0);

  const gitignoreCheck: AuditCheck = {
    id: 'gitignore-hygiene',
    title: '.gitignore Kapsamı',
    status: computeStatus(gitignorePoints, 6, 3),
    points: gitignorePoints,
    maxPoints: 6,
    evidence: hasGitignore
      ? hasIgnoreRules
        ? '.gitignore mevcut ve ortam/derleme çıktılarını (.env, node_modules, dist vb.) hariç tutuyor.'
        : '.gitignore mevcut ancak yaygın .env veya build çıktı kuralları eksik görünüyor.'
      : 'Kök dizinde .gitignore dosyası bulunamadı.',
    recommendation:
      gitignorePoints < 6
        ? '.gitignore dosyasına .env, .env.*, node_modules ve dist kurallarını ekle.'
        : undefined,
  };

  const hasSecurityMd =
    lowerPaths.has('security.md') || lowerPaths.has('.github/security.md');
  const hasCodeowners =
    lowerPaths.has('.github/codeowners') ||
    lowerPaths.has('codeowners') ||
    lowerPaths.has('docs/codeowners');
  const governancePoints = hasSecurityMd || hasCodeowners ? 5 : 0;

  const governanceCheck: AuditCheck = {
    id: 'security-governance',
    title: 'SECURITY.md & CODEOWNERS',
    status: governancePoints === 5 ? 'pass' : 'warn',
    points: governancePoints,
    maxPoints: 5,
    evidence:
      hasSecurityMd || hasCodeowners
        ? [
            hasSecurityMd ? 'SECURITY.md' : null,
            hasCodeowners ? 'CODEOWNERS' : null,
          ]
            .filter(Boolean)
            .join(' + ') + ' tanımlı.'
        : 'SECURITY.md veya CODEOWNERS dosyası bulunamadı.',
    recommendation:
      governancePoints < 5
        ? 'Güvenlik bildirimi için SECURITY.md ve PR onay sahipleri için .github/CODEOWNERS ekle.'
        : undefined,
  };

  const branchRulesPoints =
    snapshot.branchRulesCount === null ? 2 : snapshot.branchRulesCount > 0 ? 4 : 0;
  const branchRulesCheck: AuditCheck = {
    id: 'branch-protection',
    title: 'Ana Dal (Branch) Koruması',
    status:
      branchRulesPoints === 4
        ? 'pass'
        : 'warn',
    points: branchRulesPoints,
    maxPoints: 4,
    evidence:
      snapshot.branchRulesCount === null
        ? `'${snapshot.defaultBranch}' dal kuralları anonim GitHub API yanıtında kısıtlı olabilir (yetki gerektirebilir).`
        : snapshot.branchRulesCount > 0
          ? `'${snapshot.defaultBranch}' dalında ${snapshot.branchRulesCount} aktif GitHub Ruleset kuralı çalışıyor.`
          : `'${snapshot.defaultBranch}' dalında aktif GitHub branch ruleset tespit edilmedi.`,
    recommendation:
      branchRulesPoints < 4
        ? `'${snapshot.defaultBranch}' dalına force-push engeli, PR zorunluluğu ve CI durum kontrolü içeren Ruleset tanımla.`
        : undefined,
  };

  const securityChecks = [
    secretCheck,
    gitignoreCheck,
    governanceCheck,
    branchRulesCheck,
  ];

  // ---------------------------------------------------------------------------
  // 2. CI/CD & AUTOMATION (25 pts)
  // ---------------------------------------------------------------------------
  const workflowFiles = snapshot.treePaths.filter((p) =>
    /^\.github\/workflows\/.+\.(yml|yaml)$/i.test(p)
  );
  const workflowPoints = workflowFiles.length > 0 ? 9 : 0;

  const workflowCheck: AuditCheck = {
    id: 'github-workflows',
    title: 'GitHub Actions İş Akışları',
    status: workflowPoints === 9 ? 'pass' : 'fail',
    points: workflowPoints,
    maxPoints: 9,
    evidence:
      workflowFiles.length > 0
        ? `${workflowFiles.length} workflow dosyası aktif: ${workflowFiles.map((f) => f.split('/').pop()).join(', ')}`
        : '.github/workflows/ altında CI/CD YAML dosyası yok.',
    recommendation:
      workflowFiles.length === 0
        ? 'Her push ve PR üzerinde test + build çalıştıran .github/workflows/ci.yml ekle.'
        : undefined,
  };

  const completedRun = snapshot.workflowRuns.find((r) => r.status === 'completed');
  let ciHealthPoints = 0;
  let ciHealthStatus: CheckStatus = 'fail';
  let ciHealthEvidence = 'Workflow çalışması bulunamadı.';
  let ciHealthRec: string | undefined;

  if (workflowFiles.length === 0) {
    ciHealthPoints = 0;
    ciHealthStatus = 'fail';
    ciHealthEvidence = 'CI iş akışı tanımlı olmadığı için koşum geçmişi yok.';
    ciHealthRec = 'Otomatik doğrulama için CI iş akışı oluştur ve çalıştır.';
  } else if (!completedRun) {
    ciHealthPoints = 4;
    ciHealthStatus = 'warn';
    ciHealthEvidence = 'Workflow dosyası var ancak son 5 kayıtta tamamlanmış koşum görünmüyor.';
    ciHealthRec = 'Son commit üzerinde CI iş akışının yeşil tamamladığını doğrula.';
  } else if (completedRun.conclusion === 'success') {
    ciHealthPoints = 7;
    ciHealthStatus = 'pass';
    ciHealthEvidence = `Son tamamlanan '${completedRun.name}' koşumu başarıyla (success) geçti.`;
  } else {
    ciHealthPoints = 1;
    ciHealthStatus = 'fail';
    ciHealthEvidence = `Son '${completedRun.name}' koşumu '${completedRun.conclusion ?? 'unknown'}' durumu ile bitti.`;
    ciHealthRec = 'Başarısız olan son CI adımını inceleyip main dalını yeniden yeşile çek.';
  }

  const ciHealthCheck: AuditCheck = {
    id: 'ci-run-health',
    title: 'Son CI Koşum Sağlığı',
    status: ciHealthStatus,
    points: ciHealthPoints,
    maxPoints: 7,
    evidence: ciHealthEvidence,
    recommendation: ciHealthRec,
  };

  const automationArtifacts: string[] = [];
  if (
    lowerPaths.has('.github/dependabot.yml') ||
    lowerPaths.has('.github/dependabot.yaml')
  ) {
    automationArtifacts.push('Dependabot');
  }
  if (lowerPaths.has('renovate.json') || lowerPaths.has('.github/renovate.json')) {
    automationArtifacts.push('Renovate');
  }
  if (
    lowerPathsList.some((p) => p.includes('pull_request_template'))
  ) {
    automationArtifacts.push('PR Şablonu');
  }
  if (lowerPathsList.some((p) => p.includes('.github/issue_template'))) {
    automationArtifacts.push('Issue Şablonu');
  }
  const automationPoints = automationArtifacts.length > 0 ? 5 : 0;

  const automationCheck: AuditCheck = {
    id: 'automation-templates',
    title: 'Dependabot & PR Şablonları',
    status: automationPoints === 5 ? 'pass' : 'warn',
    points: automationPoints,
    maxPoints: 5,
    evidence:
      automationArtifacts.length > 0
        ? `Tespit edilen otomasyon/yönetişim dosyaları: ${automationArtifacts.join(', ')}.`
        : 'Dependabot, Renovate veya PR/Issue şablonu tespit edilmedi.',
    recommendation:
      automationPoints < 5
        ? 'Otomatik bağımlılık güncellemeleri için .github/dependabot.yml ve standart PR şablonu ekle.'
        : undefined,
  };

  const releasePoints = snapshot.latestRelease ? 4 : 0;
  const releaseCheck: AuditCheck = {
    id: 'release-cadence',
    title: 'Sürümleme (GitHub Releases)',
    status: releasePoints === 4 ? 'pass' : 'warn',
    points: releasePoints,
    maxPoints: 4,
    evidence: snapshot.latestRelease
      ? `Yayınlanmış son sürüm: ${snapshot.latestRelease.tagName}`
      : 'Henüz yayınlanmış bir GitHub Release etiketi bulunmuyor.',
    recommendation:
      releasePoints === 0
        ? 'Kararlı sürümler için Semantic Versioning (ör. v1.0.0) ile ilk GitHub Release yayınla.'
        : undefined,
  };

  const cicdChecks = [
    workflowCheck,
    ciHealthCheck,
    automationCheck,
    releaseCheck,
  ];

  // ---------------------------------------------------------------------------
  // 3. CODE QUALITY, TESTS & MODERN STACK (25 pts)
  // ---------------------------------------------------------------------------
  const manifests = [
    'package.json',
    'pyproject.toml',
    'requirements.txt',
    'cargo.toml',
    'go.mod',
    'pom.xml',
    'build.gradle',
    'composer.json',
  ].filter((m) => lowerPaths.has(m));

  const hasManifest = manifests.length > 0;
  const scriptKeys = Object.keys(pkg?.scripts ?? {});
  const hasAutomationScripts =
    scriptKeys.some((s) =>
      ['build', 'test', 'lint', 'typecheck', 'verify', 'check'].some((k) =>
        s.includes(k)
      )
    ) || lowerPaths.has('makefile');
  const hasModularStructure = snapshot.treePaths.some((p) => p.includes('/'));
  const manifestPoints =
    (hasManifest ? 3 : 0) + (hasAutomationScripts || hasModularStructure ? 3 : 0);

  const manifestCheck: AuditCheck = {
    id: 'manifest-and-scripts',
    title: 'Paket Manifesti & Proje Yapısı',
    status: computeStatus(manifestPoints, 6, 3),
    points: manifestPoints,
    maxPoints: 6,
    evidence: hasManifest
      ? `Tanımlı manifest: ${manifests.join(', ')}${scriptKeys.length > 0 ? ` (${scriptKeys.slice(0, 5).join(', ')} scriptleri)` : ''}.`
      : 'Standart paket/proje manifest dosyası (package.json, pyproject.toml, Cargo.toml vb.) bulunamadı.',
    recommendation:
      manifestPoints < 6
        ? 'Standart build, test ve lint komutlarını içeren temiz bir proje manifesti tanımla.'
        : undefined,
  };

  const testFiles = snapshot.treePaths.filter((p) => TEST_FILE_RE.test(p));
  const hasTestRunnerDep = [
    'vitest',
    'jest',
    '@playwright/test',
    'cypress',
    'mocha',
    'pytest',
  ].some((d) => Boolean(allDeps[d]));

  const testPoints = testFiles.length > 0 ? 8 : hasTestRunnerDep ? 4 : 0;
  const testsCheck: AuditCheck = {
    id: 'automated-tests',
    title: 'Otomatik Test Altyapısı',
    status: computeStatus(testPoints, 8, 4),
    points: testPoints,
    maxPoints: 8,
    evidence:
      testFiles.length > 0
        ? `${testFiles.length} test dosyası bulundu (ör. ${testFiles.slice(0, 2).join(', ')}).`
        : hasTestRunnerDep
          ? 'Test aracı bağımlılıkta görünüyor fakat standart test dosyası eşleşmesi bulunamadı.'
          : 'Depoda *.test.* / *.spec.* veya tests/ altında test dosyası tespit edilmedi.',
    recommendation:
      testPoints < 8
        ? 'Kritik iş mantığı ve servis katmanı için Vitest / Jest / Pytest birim testleri ekle.'
        : undefined,
  };

  const tsStrictStatus = detectStrictTypeScript(snapshot.tsconfigRaw);
  const usesCompiledTypedLang = Object.keys(snapshot.languages).some((lang) =>
    COMPILED_TYPED_LANGS.has(lang)
  );
  const usesModernBundler = Boolean(
    allDeps.vite || allDeps.next || allDeps.astro || allDeps.esbuild || allDeps['@rsbuild/core']
  );

  let typePoints = 0;
  let typeEvidence = 'Statik tip denetimi veya modern derleyici sinyali sınırlı.';
  if (tsStrictStatus === 'strict' || usesCompiledTypedLang) {
    typePoints = 6;
    typeEvidence =
      tsStrictStatus === 'strict'
        ? `TypeScript strict modu aktif${usesModernBundler ? ' ve modern bundler (Vite/Next/Astro) kullanılıyor.' : '.'}`
        : 'Güçlü statik tipli sistem dili kullanılıyor.';
  } else if (
    tsStrictStatus === 'unconfirmed' ||
    snapshot.languages.TypeScript ||
    usesModernBundler ||
    snapshot.languages.Python
  ) {
    typePoints = 3;
    typeEvidence =
      tsStrictStatus === 'unconfirmed'
        ? 'TypeScript kullanılıyor ancak tsconfig içinde strict: true doğrulanamadı.'
        : 'Modern araç zinciri tespit edildi; katı tip yapılandırması önerilir.';
  }

  const typeSafetyCheck: AuditCheck = {
    id: 'type-safety-modern',
    title: 'Tip Güvenliği & Modern Stack',
    status: computeStatus(typePoints, 6, 3),
    points: typePoints,
    maxPoints: 6,
    evidence: typeEvidence,
    recommendation:
      typePoints < 6
        ? 'tsconfig içinde "strict": true açarak derleme zamanında null/tip hatalarını yakala.'
        : undefined,
  };

  const legacyPackages: LegacyPackageWarning[] = [];
  for (const [legacyPkg, replacement] of Object.entries(LEGACY_PACKAGE_MAP)) {
    if (allDeps[legacyPkg]) {
      legacyPackages.push({ name: legacyPkg, replacement });
    }
  }
  const freshnessPoints =
    legacyPackages.length === 0 ? 5 : legacyPackages.length === 1 ? 2 : 0;

  const freshnessCheck: AuditCheck = {
    id: 'dependency-freshness',
    title: 'Güncel SDK & Bağımlılık Hijyeni',
    status: computeStatus(freshnessPoints, 5, 2),
    points: freshnessPoints,
    maxPoints: 5,
    evidence:
      legacyPackages.length === 0
        ? 'Bilinen eski/kullanımdan kalkmış bağımlılık (@google/generative-ai, moment, request, tslint vb.) tespit edilmedi.'
        : `Eski paket tespit edildi: ${legacyPackages.map((p) => `${p.name} → ${p.replacement}`).join('; ')}`,
    recommendation:
      legacyPackages.length > 0
        ? `Önerilen modern paketlere geç: ${legacyPackages.map((p) => p.replacement).join(', ')}.`
        : undefined,
  };

  const qualityChecks = [
    manifestCheck,
    testsCheck,
    typeSafetyCheck,
    freshnessCheck,
  ];

  // ---------------------------------------------------------------------------
  // 4. DOCUMENTATION & SHOWCASE (25 pts)
  // ---------------------------------------------------------------------------
  const readme = snapshot.readmeContent ?? '';
  const hasReadme = readme.trim().length > 0;
  const hasHeadings = /^#{1,3}\s+\S+/m.test(readme);
  const hasCodeBlock = /```/.test(readme);
  let readmePoints = 0;
  if (hasReadme) {
    if (readme.length >= 600 && hasHeadings && hasCodeBlock) {
      readmePoints = 8;
    } else if (readme.length >= 200) {
      readmePoints = 5;
    } else {
      readmePoints = 2;
    }
  }

  const readmeCheck: AuditCheck = {
    id: 'readme-depth',
    title: 'README Derinliği & Kurulum',
    status: computeStatus(readmePoints, 8, 2),
    points: readmePoints,
    maxPoints: 8,
    evidence: hasReadme
      ? `README (${readme.length.toLocaleString('tr-TR')} karakter)${hasHeadings ? ', başlık hiyerarşisi' : ''}${hasCodeBlock ? ' ve kod blokları içeriyor.' : ' içeriyor ancak kod örneği eksik.'}`
      : 'README.md dosyası bulunamadı veya boş.',
    recommendation:
      readmePoints < 8
        ? 'README içine kurulum adımları, mimari özeti ve çalıştırılabilir kod/komut örnekleri ekle.'
        : undefined,
  };

  const hasImages = /!\[[^\]]*\]\([^)]+\)|<img\s+/i.test(readme);
  const hasMermaid = /```mermaid/i.test(readme);
  const visualsPoints = hasImages || hasMermaid ? 5 : 0;

  const visualsCheck: AuditCheck = {
    id: 'readme-visuals',
    title: 'Ekran Görüntüsü / Mimari Diyagram',
    status: visualsPoints === 5 ? 'pass' : 'warn',
    points: visualsPoints,
    maxPoints: 5,
    evidence:
      visualsPoints === 5
        ? [
            hasImages ? 'Görsel/ekran görüntüsü' : null,
            hasMermaid ? 'Mermaid mimari diyagramı' : null,
          ]
            .filter(Boolean)
            .join(' ve ') + ' mevcut.'
        : 'README içinde ekran görüntüsü veya Mermaid mimari diyagramı bulunamadı.',
    recommendation:
      visualsPoints === 0
        ? 'README içine canlı ekran görüntüsü veya ```mermaid mimari diyagramı ekleyerek ilk bakışta anlaşılırlığı artır.'
        : undefined,
  };

  const hasDescription = Boolean(snapshot.description?.trim());
  const topicPoints =
    snapshot.topics.length >= 3 ? 2 : snapshot.topics.length >= 1 ? 1 : 0;
  const hasHomepage = Boolean(snapshot.homepage?.trim());
  const metadataPoints =
    (hasDescription ? 2 : 0) + topicPoints + (hasHomepage ? 3 : 0);

  const metadataCheck: AuditCheck = {
    id: 'repo-metadata',
    title: 'Açıklama, Etiketler & Canlı Demo',
    status: computeStatus(metadataPoints, 7, 3),
    points: metadataPoints,
    maxPoints: 7,
    evidence: [
      hasDescription ? 'Açıklama var' : 'Açıklama eksik',
      `${snapshot.topics.length} topic`,
      hasHomepage ? 'Canlı demo URL tanımlı' : 'Homepage URL yok',
    ].join(' · '),
    recommendation:
      metadataPoints < 7
        ? 'GitHub depo sağ paneline kısa açıklama, en az 3 topic ve canlı demo/Pages bağlantısı ekle.'
        : undefined,
  };

  const hasLicense = Boolean(snapshot.licenseName);
  const pushedMs = new Date(snapshot.pushedAt).getTime();
  const daysSincePush = Number.isFinite(pushedMs)
    ? Math.max(0, Math.round((Date.now() - pushedMs) / MS_PER_DAY))
    : 999;
  const isActivelyMaintained = !snapshot.archived && daysSincePush <= 180;
  const licenseActivityPoints =
    (hasLicense ? 3 : 0) + (isActivelyMaintained ? 2 : 0);

  const licenseActivityCheck: AuditCheck = {
    id: 'license-and-activity',
    title: 'Lisans & Güncel Bakım',
    status: computeStatus(licenseActivityPoints, 5, 2),
    points: licenseActivityPoints,
    maxPoints: 5,
    evidence: `${hasLicense ? `${snapshot.licenseName} lisansı` : 'Lisans tanımlı değil'} · Son push: ${daysSincePush} gün önce${snapshot.archived ? ' (Arşivlenmiş)' : ''}.`,
    recommendation:
      licenseActivityPoints < 5
        ? 'Açık kaynak lisans (ör. MIT) ekleyip depoyu güncel tut.'
        : undefined,
  };

  const docsChecks = [
    readmeCheck,
    visualsCheck,
    metadataCheck,
    licenseActivityCheck,
  ];

  // ---------------------------------------------------------------------------
  // AGGREGATION
  // ---------------------------------------------------------------------------
  const buildCategory = (
    id: CategoryScore['id'],
    label: string,
    checks: AuditCheck[]
  ): CategoryScore => ({
    id,
    label,
    score: checks.reduce((sum, c) => sum + c.points, 0),
    maxScore: checks.reduce((sum, c) => sum + c.maxPoints, 0),
    checks,
  });

  const categories: CategoryScore[] = [
    buildCategory('security', 'Güvenlik & Sır Hijyeni', securityChecks),
    buildCategory('cicd', 'CI/CD & Otomasyon', cicdChecks),
    buildCategory('quality', 'Kod Kalitesi & Test', qualityChecks),
    buildCategory('docs', 'Dokümantasyon & Vitrin', docsChecks),
  ];

  const totalScore = categories.reduce((sum, cat) => sum + cat.score, 0);

  let grade: AuditGrade = 'D';
  if (totalScore >= 90) grade = 'A+';
  else if (totalScore >= 80) grade = 'A';
  else if (totalScore >= 65) grade = 'B';
  else if (totalScore >= 50) grade = 'C';

  // Cap grade at B if critical secret exposure exists
  if (criticalAlerts.length > 0 && (grade === 'A+' || grade === 'A')) {
    grade = 'B';
  }

  const topPriorities = categories
    .flatMap((cat) => cat.checks)
    .filter((check) => check.recommendation && check.maxPoints - check.points > 0)
    .sort((a, b) => b.maxPoints - b.points - (a.maxPoints - a.points))
    .slice(0, 5)
    .map(
      (check) =>
        `[+${check.maxPoints - check.points}p potansiyel] ${check.title}: ${check.recommendation}`
    );

  if (criticalAlerts.length > 0) {
    topPriorities.unshift(
      'KRİTİK GÜVENLİK: Açığa çıkmış gizli dosya tespit edildiği için genel not en fazla B olarak sınırlandı.'
    );
  }

  return {
    snapshot,
    totalScore,
    grade,
    categories,
    criticalAlerts,
    topPriorities: topPriorities.slice(0, 5),
    detectedStack: collectDetectedStack(snapshot, pkg, lowerPaths),
    legacyPackages,
  };
}

export function exportReportMarkdown(report: RepoAuditReport): string {
  const { snapshot, totalScore, grade, categories, criticalAlerts, topPriorities } =
    report;
  const lines: string[] = [];

  lines.push(`# RepoGuard Denetim Raporu — ${snapshot.fullName}`);
  lines.push('');
  lines.push(`- **Depo:** ${snapshot.htmlUrl}`);
  lines.push(`- **Genel Sağlık Skoru:** **${totalScore} / 100** (Not: **${grade}**)`);
  lines.push(`- **Varsayılan Dal:** \`${snapshot.defaultBranch}\``);
  lines.push(`- **Tarama Zamanı:** ${new Date(snapshot.fetchedAt).toLocaleString('tr-TR')}`);
  lines.push('');

  if (criticalAlerts.length > 0) {
    lines.push('## Kritik Güvenlik Uyarıları');
    lines.push('');
    for (const alert of criticalAlerts) {
      lines.push(`- **KRİTİK:** ${alert}`);
    }
    lines.push('');
  }

  lines.push('## Kategori Skorları');
  lines.push('');
  lines.push('| Kategori | Skor |');
  lines.push('| --- | --- |');
  for (const cat of categories) {
    lines.push(`| ${cat.label} | ${cat.score} / ${cat.maxScore} |`);
  }
  lines.push('');

  for (const cat of categories) {
    lines.push(`## ${cat.label} (${cat.score}/${cat.maxScore})`);
    lines.push('');
    for (const check of cat.checks) {
      const tag =
        check.status === 'pass'
          ? '[PASS]'
          : check.status === 'warn'
            ? '[WARN]'
            : '[FAIL]';
      lines.push(
        `- ${tag} **${check.title}** (${check.points}/${check.maxPoints}p): ${check.evidence}`
      );
      if (check.recommendation) {
        lines.push(`  - *Öneri:* ${check.recommendation}`);
      }
    }
    lines.push('');
  }

  if (topPriorities.length > 0) {
    lines.push('## Öncelikli Aksiyonlar');
    lines.push('');
    topPriorities.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item}`);
    });
    lines.push('');
  }

  lines.push('---');
  lines.push('*RepoGuard ile oluşturuldu.*');

  return lines.join('\n');
}
