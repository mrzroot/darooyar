import type {
  AnalysisReport,
  DrugInteraction,
  InteractionSeverity,
  SelectedDrug,
} from './types.ts';

interface GeminiRegimenPayload {
  extractedDrugNames?: string[];
  summary?: string;
  interactions?: Array<{
    drugA?: string;
    drugB?: string;
    severity?: InteractionSeverity;
    titleFa?: string;
    mechanismFa?: string;
    actionFa?: string;
  }>;
  spacingTips?: string[];
}

const VALID_SEVERITIES = new Set<InteractionSeverity>(['major', 'moderate', 'minor']);

const SYSTEM_PROMPT = `شما یک دستیار داروساز بالینی فارسی‌زبان هستید.
لیست داروهای کاربر (و در صورت وجود، تصویر نسخه یا جعبه داروها) را بررسی کنید و فقط و فقط یک JSON معتبر با ساختار زیر برگردانید:
{
  "extractedDrugNames": ["نام داروهای خوانده‌شده از تصویر در صورت وجود"],
  "summary": "خلاصه دو جمله‌ای وضعیت ایمنی داروها به فارسی ساده و آرام‌بخش",
  "interactions": [
    {
      "drugA": "نام فارسی داروی اول",
      "drugB": "نام فارسی داروی دوم",
      "severity": "major" | "moderate" | "minor",
      "titleFa": "عنوان کوتاه تداخل",
      "mechanismFa": "توضیح ساده که چرا تداخل دارند",
      "actionFa": "اقدام عملی و امن (بدون دستور قطع خودسرانه داروی حیاتی)"
    }
  ],
  "spacingTips": ["نکته کوتاه درباره فاصله زمانی مصرف یا تغذیه در صورت نیاز"]
}
فقط تداخل‌های بالینی واقعی و مهم را گزارش کنید و به کاربر یادآوری کنید بدون نظر پزشک داروهای اصلی را قطع نکند.`;

export async function analyzeRegimenWithGemini(params: {
  apiKey: string;
  selected: SelectedDrug[];
  imageBase64?: string;
  imageMimeType?: string;
  offlineReport: AnalysisReport;
}): Promise<AnalysisReport & { extractedDrugNames?: string[] }> {
  const { apiKey, selected, imageBase64, imageMimeType, offlineReport } = params;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('کلید Gemini API وارد نشده است.');
  }

  const drugListText =
    selected.length > 0
      ? selected
          .map(
            (d, i) =>
              `${i + 1}. ${d.faName}${d.enName ? ` (${d.enName})` : ''} - ${d.timesPerDay} بار در روز${
                d.dosageNote ? ` (${d.dosageNote})` : ''
              }`,
          )
          .join('\n')
      : 'لیست دارویی وارد نشده؛ تصویر پیوست‌شده را بخوان و داروهای داخل آن را بررسی کن.';

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: `${SYSTEM_PROMPT}\n\nداروهای انتخاب‌شده:\n${drugListText}` },
  ];

  if (imageBase64 && imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
  }

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(trimmedKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      },
    );
  } catch {
    throw new Error('خطا در اتصال به سرویس Gemini. وضعیت اینترنت خود را بررسی کنید.');
  }

  if (!response.ok) {
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error('کلید Gemini API نامعتبر است یا دسترسی ندارد.');
    }
    if (response.status === 429) {
      throw new Error('سقف درخواست رایگان Gemini موقتاً پر شده است. کمی بعد دوباره تلاش کنید.');
    }
    throw new Error(`خطای سرویس Gemini (کد ${response.status}).`);
  }

  const raw = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const jsonText = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!jsonText) {
    throw new Error('پاسخ معتبری از Gemini دریافت نشد.');
  }

  let parsed: GeminiRegimenPayload;
  try {
    parsed = JSON.parse(jsonText) as GeminiRegimenPayload;
  } catch {
    throw new Error('خروجی هوش مصنوعی قابل خواندن نبود. لطفاً دوباره امتحان کنید.');
  }

  const geminiInteractions: DrugInteraction[] = (parsed.interactions ?? [])
    .filter((item) => item.titleFa && item.mechanismFa && item.actionFa)
    .map((item, idx) => ({
      id: `gemini-int-${idx}-${Date.now()}`,
      drugs: [item.drugA?.trim() || 'داروی ۱', item.drugB?.trim() || 'داروی ۲'],
      drugNamesFa: [item.drugA?.trim() || 'داروی ۱', item.drugB?.trim() || 'داروی ۲'],
      severity: item.severity && VALID_SEVERITIES.has(item.severity) ? item.severity : 'moderate',
      titleFa: item.titleFa!.trim(),
      mechanismFa: item.mechanismFa!.trim(),
      actionFa: item.actionFa!.trim(),
      source: 'gemini',
    }));

  const mergedInteractions = [...offlineReport.interactions];
  for (const gi of geminiInteractions) {
    const duplicate = offlineReport.interactions.some(
      (oi) =>
        oi.titleFa === gi.titleFa ||
        (oi.drugNamesFa &&
          gi.drugNamesFa &&
          ((oi.drugNamesFa[0].includes(gi.drugNamesFa[0].slice(0, 5)) &&
            oi.drugNamesFa[1].includes(gi.drugNamesFa[1].slice(0, 5))) ||
            (oi.drugNamesFa[0].includes(gi.drugNamesFa[1].slice(0, 5)) &&
              oi.drugNamesFa[1].includes(gi.drugNamesFa[0].slice(0, 5))))),
    );
    if (!duplicate) {
      mergedInteractions.push(gi);
    }
  }

  const rank = { major: 0, moderate: 1, minor: 2 } as const;
  mergedInteractions.sort((a, b) => rank[a.severity] - rank[b.severity]);

  const mergedTips = [...offlineReport.spacingTips];
  for (const tip of parsed.spacingTips ?? []) {
    const clean = tip.trim();
    if (clean && !mergedTips.includes(clean)) {
      mergedTips.push(clean);
    }
  }

  return {
    ...offlineReport,
    interactions: mergedInteractions,
    spacingTips: mergedTips,
    summary: parsed.summary?.trim() || offlineReport.summary,
    engineUsed: 'hybrid',
    extractedDrugNames: parsed.extractedDrugNames?.map((n) => n.trim()).filter(Boolean),
  };
}
