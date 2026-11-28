import { GoogleGenAI } from '@google/genai';
import type { GeminiModelId, RepoAuditReport, RepoGuardSettings } from '../types.ts';

const SYSTEM_INSTRUCTION = [
  'Sen kıdemli bir yazılım mimarı ve teknik mülakat koçusun.',
  'Sana verilen gerçek GitHub depo denetim verilerine dayanarak Türkçe, net ve savunulabilir bir teknik brifing üret.',
  'ASLA depoda gözlemlenmeyen dosya, test veya kütüphane adı uydurma.',
  'Yanıtını şu 3 kısa Markdown başlığında yapılandır:',
  '## 1. 30 Saniyelik Mimari Asansör Konuşması',
  '## 2. Mülakatta Gelebilecek 3 Zor Soru & Gerçek Kanıtlı Yanıtlar',
  '## 3. Skoru En Hızlı Yükseltecek İlk 3 Somut PR',
].join('\n');

const FALLBACK_MODELS: GeminiModelId[] = [
  'gemini-4-hydrogen',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
];

export interface AiBriefResult {
  markdown: string;
  usedModel: string;
}

function buildAuditPrompt(report: RepoAuditReport): string {
  const { snapshot, totalScore, grade, categories, criticalAlerts, detectedStack } =
    report;
  const languages = Object.entries(snapshot.languages)
    .slice(0, 5)
    .map(([lang, bytes]) => `${lang}: ${bytes} bayt`)
    .join(', ');

  const checkSummary = categories
    .map((cat) => {
      const items = cat.checks
        .map(
          (c) =>
            `  - [${c.status.toUpperCase()}] ${c.title} (${c.points}/${c.maxPoints}): ${c.evidence}${c.recommendation ? ` -> Öneri: ${c.recommendation}` : ''}`
        )
        .join('\n');
      return `${cat.label} (${cat.score}/${cat.maxScore}):\n${items}`;
    })
    .join('\n\n');

  const samplePaths = snapshot.treePaths.slice(0, 45).join(', ');

  return [
    `Depo: ${snapshot.fullName}`,
    `Açıklama: ${snapshot.description || '(Yok)'}`,
    `Genel Skor: ${totalScore}/100 (Not: ${grade})`,
    `Tespit Edilen Stack: ${detectedStack.join(', ') || '(Belirlenemedi)'}`,
    `Diller: ${languages || '(Yok)'}`,
    `Yıldız: ${snapshot.stars} | Fork: ${snapshot.forks} | Lisans: ${snapshot.licenseName || 'Yok'} | Demo: ${snapshot.homepage || 'Yok'}`,
    `Kritik Uyarılar: ${criticalAlerts.length > 0 ? criticalAlerts.join(' | ') : 'Yok'}`,
    `Örnek Ağaç Dosyaları (ilk 45): ${samplePaths}`,
    '',
    'Kategori Bulguları:',
    checkSummary,
  ].join('\n');
}

export async function generateInterviewBrief(
  report: RepoAuditReport,
  settings: RepoGuardSettings
): Promise<AiBriefResult> {
  const apiKey = settings.geminiApiKey.trim();
  if (!apiKey) {
    throw new Error(
      "Gemini API anahtarı bulunamadı. Ayarlar penceresinden ücretsiz Gemini API anahtarını tarayıcıya ekleyebilirsin."
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = buildAuditPrompt(report);

  const modelQueue: GeminiModelId[] = [
    settings.geminiModel,
    ...FALLBACK_MODELS.filter((m) => m !== settings.geminiModel),
  ];

  let lastError: unknown;

  for (const model of modelQueue) {
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: SYSTEM_INSTRUCTION,
        input: prompt,
        store: false,
      });

      const text = interaction.output_text?.trim();
      if (text) {
        return {
          markdown: text,
          usedModel: model,
        };
      }
      lastError = new Error(`Model (${model}) boş yanıt döndürdü.`);
    } catch (err) {
      lastError = err;
    }
  }

  const reason =
    lastError instanceof Error ? lastError.message : 'Bilinmeyen Gemini API hatası';
  throw new Error(
    `Gemini brifingi oluşturulamadı (${reason}). API anahtarını veya kota durumunu Ayarlar'dan kontrol et.`
  );
}
