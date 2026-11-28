# RepoGuard

[![CI](https://github.com/Suats7/repoguard/actions/workflows/ci.yml/badge.svg)](https://github.com/Suats7/repoguard/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/Suats7/repoguard/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/Suats7/repoguard/actions/workflows/deploy-pages.yml)

**RepoGuard**, herhangi bir GitHub deposunu **güvenlik & sır hijyeni, CI/CD sağlığı, modern stack & test altyapısı ve dokümantasyon kalitesi** açısından canlı tarayıp **0–100 arası deterministik skor (`A+`–`D`)** üreten açık kaynak bir mühendislik denetim aracıdır.

Canlı Demo: **https://suats7.github.io/repoguard/**

---

## Özellikler

- **Deterministik 4 Kategorili Skorlama (100 Puan):**
  - **Güvenlik & Sır Hijyeni (25p):** `.env` / `.pem` / `.key` sızıntısı (`.env.example` şablonları güvenli sayılır), `.gitignore` kapsamı, `SECURITY.md` / `CODEOWNERS` ve varsayılan dal koruması (Ruleset). Açığa çıkmış gizli dosya tespitinde genel not en fazla `B` ile sınırlandırılır.
  - **CI/CD & Otomasyon (25p):** `.github/workflows` dosyaları, son koşum (`success`) durumu, Dependabot / PR şablonları ve GitHub Release sürümleme disiplini.
  - **Kod Kalitesi & Modern Stack (25p):** Manifest & scriptler, test dosyası kapsamı (`*.test.*` / `*.spec.*`), TypeScript `strict: true` / statik tip denetimi ve kullanımdan kalkmış eski paket (`@google/generative-ai`, `moment`, `react-scripts` vb.) uyarıları.
  - **Dokümantasyon & Vitrin (25p):** README derinliği, ekran görüntüsü / Mermaid diyagramı, depo açıklaması + topic + canlı demo URL'i ve açık kaynak lisans + bakım güncelliği.
- **Karşılaştırma Modu (Compare View):** İki GitHub deposunu paralel çekip kategori bazlı puan farklarıyla yan yana kıyaslama.
- **Kota Dostu Tarama + Önbellek:** Anonim taramalarda `README.md`, `package.json`, `.gitignore` ve `tsconfig` içeriklerini `raw.githubusercontent.com` üzerinden okuyarak saatlik 60 istek GitHub REST kotasını korur; sonuçları 5 dakika istemci tarafında önbellekler.
- **Opsiyonel Gemini 4 Mülakat Savunma Brifingi:** `@google/genai` (GA `v1` Interactions API, `gemini-4-hydrogen`, `store: false`) ile yalnız tarayıcı `localStorage` anahtarı üzerinden gerçek bulgulara dayalı mülakat hazırlık özeti ve ilk 3 PR önerisi üretir.
- **Markdown Rapor Dışa Aktarımı:** Tek tıkla indirilebilir `.md` denetim raporu.

---

## Veri Akışı ve Mimari

```mermaid
flowchart LR
    U["Kullanıcı (Tarayıcı)"] -->|owner/repo veya URL| P["parseRepoInput"]
    P --> C{"5 dk Önbellek"}
    C -->|Hit| E["evaluateRepository (Pure TS)"]
    C -->|Miss| G["GitHub REST API (Metadata, Tree, Runs, Releases, Rules)"]
    G --> R["raw.githubusercontent.com (README, package.json, tsconfig, .gitignore)"]
    R --> E
    E --> UI["ScoreGauge + CategoryRadar + Markdown İndir"]
    E -->|Opsiyonel (store: false)| AI["@google/genai Interactions API (gemini-4-hydrogen)"]
    AI --> UI
```

---

## Teknoloji Yığını

- **Frontend:** React 19, TypeScript (`strict: true`), Tailwind CSS v4
- **Build & Chunking:** Vite 8 (Rolldown native `codeSplitting.groups`, `AiBriefPanel` ve `CompareView` route/panel bazlı lazy loading)
- **Test:** Vitest 5 (`githubService.test.ts` + `auditEngine.test.ts`)
- **AI (Opsiyonel):** `@google/genai` v3.6+ Interactions API (`gemini-4-hydrogen` varsayılan)

---

## Yerel Geliştirme

```bash
git clone https://github.com/Suats7/repoguard.git
cd repoguard
npm install
npm test
npm run dev
```

Üretim derlemesi için:

```bash
npm run build
```

---

## Güvenlik Notu

- Depoda sabit gömülü API anahtarı veya `.env` dosyası bulunmaz.
- İsteğe bağlı eklenen GitHub Token ve Gemini API anahtarı yalnızca kullanıcının tarayıcısındaki `localStorage` alanında saklanır; üçüncü taraf sunuculara gönderilmez.

---

## Lisans

[MIT](./LICENSE)
