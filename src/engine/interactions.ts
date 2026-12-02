import { DRUGS, INTERACTIONS } from './drugs.ts';
import type {
  AnalysisReport,
  Drug,
  DrugInteraction,
  InteractionSeverity,
  ScheduleSlotItem,
  SelectedDrug,
  TimeSlot,
} from './types.ts';

const SEVERITY_RANK: Record<InteractionSeverity, number> = {
  major: 0,
  moderate: 1,
  minor: 2,
};

export const TIME_SLOT_META: Array<{ key: TimeSlot; label: string; hint: string }> = [
  { key: 'fasting', label: 'ناشتا (پیش از صبحانه)', hint: '۳۰ تا ۶۰ دقیقه قبل از غذا' },
  { key: 'morning', label: 'صبح (همراه یا بعد از صبحانه)', hint: 'حدود ۸ تا ۹ صبح' },
  { key: 'noon', label: 'ظهر (همراه یا بعد از ناهار)', hint: 'حدود ۱۳ تا ۱۴' },
  { key: 'evening', label: 'عصر', hint: 'حدود ۱۷ تا ۱۸' },
  { key: 'night', label: 'شب / قبل از خواب', hint: 'حدود ۲۱ تا ۲۳' },
];

export function normalizeQuery(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/ك/g, 'ک')
    .replace(/[يى]/g, 'ی')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u200C\u200B\u00A0]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function searchDrugs(query: string): Drug[] {
  const norm = normalizeQuery(query);
  if (!norm) return DRUGS.slice(0, 8);

  return DRUGS.filter((drug) => {
    const haystack = [drug.faName, drug.enName, drug.categoryFa, ...drug.aliases]
      .map(normalizeQuery)
      .join(' | ');
    return haystack.includes(norm);
  });
}

export function findDrugById(drugId?: string): Drug | undefined {
  if (!drugId) return undefined;
  return DRUGS.find((d) => d.id === drugId);
}

export function checkOfflineInteractions(selected: SelectedDrug[]): DrugInteraction[] {
  const knownIds = new Set(selected.map((item) => item.drugId).filter(Boolean) as string[]);
  const matched: DrugInteraction[] = [];

  for (const rule of INTERACTIONS) {
    const [a, b] = rule.drugs;
    if (knownIds.has(a) && knownIds.has(b)) {
      const drugA = findDrugById(a);
      const drugB = findDrugById(b);
      matched.push({
        ...rule,
        drugNamesFa: [drugA?.faName ?? a, drugB?.faName ?? b],
      });
    }
  }

  return matched.sort((x, y) => SEVERITY_RANK[x.severity] - SEVERITY_RANK[y.severity]);
}

function resolveSlotsForDrug(
  item: SelectedDrug,
  catalogDrug: Drug | undefined,
  selectedIds: Set<string>,
): { slots: TimeSlot[]; overrideNote?: string } {
  // Calcium and iron block levothyroxine absorption: keep every dose out of the fasting/morning window.
  const awayFromLevo = selectedIds.has('levothyroxine') && ['calcium', 'iron'].includes(item.drugId ?? '');
  if (item.timesPerDay === 3) {
    return awayFromLevo
      ? { slots: ['noon', 'evening', 'night'], overrideNote: 'همه نوبت‌ها با فاصله از لووتیروکسین ناشتا' }
      : { slots: ['morning', 'noon', 'night'] };
  }
  if (item.timesPerDay === 2) {
    if (awayFromLevo) {
      return { slots: ['noon', 'night'], overrideNote: 'هر دو نوبت با فاصله از لووتیروکسین ناشتا' };
    }
    if (catalogDrug?.mealTiming === 'before_meal') {
      return { slots: ['fasting', 'evening'] };
    }
    return { slots: ['morning', 'night'] };
  }

  // Single daily dose with smart absorption spacing
  if (item.drugId === 'calcium' && (selectedIds.has('levothyroxine') || selectedIds.has('ciprofloxacin'))) {
    return {
      slots: ['noon'],
      overrideNote: 'به دلیل فاصله زمانی از داروی ناشتا/آنتی‌بیوتیک در نوبت ظهر قرار گرفت',
    };
  }

  if (item.drugId === 'iron' && (selectedIds.has('levothyroxine') || selectedIds.has('calcium'))) {
    return {
      slots: ['evening'],
      overrideNote: 'برای جلوگیری از کاهش جذب، با فاصله از لووتیروکسین و کلسیم در نوبت عصر قرار گرفت',
    };
  }

  if (
    (item.drugId === 'omeprazole' || item.drugId === 'pantoprazole') &&
    selectedIds.has('levothyroxine')
  ) {
    return {
      slots: ['evening'],
      overrideNote: '۳۰ دقیقه قبل از شام (تا با لووتیروکسین ناشتا تداخل جذبی نداشته باشد)',
    };
  }

  return { slots: [catalogDrug?.defaultSlots[0] ?? 'morning'] };
}

export function buildDailySchedule(selected: SelectedDrug[]): {
  schedule: Record<TimeSlot, ScheduleSlotItem[]>;
  spacingTips: string[];
} {
  const schedule: Record<TimeSlot, ScheduleSlotItem[]> = {
    fasting: [],
    morning: [],
    noon: [],
    evening: [],
    night: [],
  };

  const selectedIds = new Set(selected.map((s) => s.drugId).filter(Boolean) as string[]);
  const spacingTips: string[] = [];
  const slotsOf = (drugId: string) =>
    new Set(
      selected
        .filter((s) => s.drugId === drugId)
        .flatMap((s) => resolveSlotsForDrug(s, findDrugById(s.drugId), selectedIds).slots),
    );

  if (selectedIds.has('levothyroxine') && (selectedIds.has('calcium') || selectedIds.has('iron'))) {
    spacingTips.push(
      'فاصله ۴ ساعته لووتیروکسین با مکمل‌ها: لووتیروکسین را صبح ناشتا و قرص آهن یا کلسیم را در نوبت ظهر/عصر مصرف کنید.',
    );
  }
  if (selectedIds.has('iron') && selectedIds.has('calcium')) {
    const ironSlots = slotsOf('iron');
    const shared = [...slotsOf('calcium')].filter((slot) => ironSlots.has(slot));
    spacingTips.push(
      shared.length === 0
        ? 'فاصله ۲ ساعته آهن و کلسیم: کلسیم جذب آهن را کم می‌کند؛ در این برنامه آهن و کلسیم در نوبت‌های جدا قرار گرفته‌اند.'
        : 'هشدار: با این تعداد نوبت، آهن و کلسیم در یک نوبت افتاده‌اند و فاصله ۲ ساعته رعایت نمی‌شود. برای تنظیم ساعت مصرف با داروساز مشورت کنید.',
    );
  }
  if (selectedIds.has('ciprofloxacin') && (selectedIds.has('calcium') || selectedIds.has('iron'))) {
    spacingTips.push(
      'فاصله آنتی‌بیوتیک سیپروفلوکساسین با آهن و کلسیم/لبنیات: حداقل ۲ ساعت قبل یا ۴ ساعت بعد مصرف شود.',
    );
    const ciproSlots = slotsOf('ciprofloxacin');
    if ([...slotsOf('calcium'), ...slotsOf('iron')].some((slot) => ciproSlots.has(slot))) {
      spacingTips.push(
        'هشدار: در این برنامه سیپروفلوکساسین با آهن یا کلسیم در یک نوبت افتاده است. برای جدا کردن ساعت‌ها با داروساز مشورت کنید.',
      );
    }
  }
  if (selectedIds.has('iron')) {
    spacingTips.push('نکته جذب آهن: از مصرف چای و قهوه تا ۲ ساعت پیش و پس از قرص آهن خودداری کنید.');
  }

  for (const item of selected) {
    const catalogDrug = findDrugById(item.drugId);
    const { slots, overrideNote } = resolveSlotsForDrug(item, catalogDrug, selectedIds);

    for (const slot of slots) {
      schedule[slot].push({
        id: `${item.id}-${slot}`,
        faName: item.faName,
        enName: item.enName,
        dosageNote: item.dosageNote,
        mealNoteFa: overrideNote ?? catalogDrug?.mealNoteFa ?? 'مطابق دستور پزشک یا برچسب دارو',
        badgeFa: item.timesPerDay > 1 ? `${item.timesPerDay} نوبت در روز` : undefined,
      });
    }
  }

  return { schedule, spacingTips };
}

export function analyzeRegimenOffline(selected: SelectedDrug[]): AnalysisReport {
  const interactions = checkOfflineInteractions(selected);
  const { schedule, spacingTips } = buildDailySchedule(selected);

  const majorCount = interactions.filter((i) => i.severity === 'major').length;
  const moderateCount = interactions.filter((i) => i.severity === 'moderate').length;

  // Free-text drugs (no drugId) are invisible to the offline rules, so silence about them is not safety.
  const unknownNames = selected.filter((item) => !findDrugById(item.drugId)).map((item) => item.faName);
  const unknownList = `${unknownNames.length} دارو (${unknownNames.join('، ')})`;

  let summary: string;
  if (selected.length === 0) {
    summary = 'هنوز دارویی انتخاب نشده است.';
  } else if (interactions.length === 0 && unknownNames.length > 0) {
    summary = `تداخلی در پایگاه داخلی پیدا نشد، اما ${unknownList} در این پایگاه نیست و تداخل‌های آن بررسی نشده است؛ پس نبودِ هشدار به معنی بی‌خطر بودن این برنامه نیست. پیش از مصرف هم‌زمان با پزشک یا داروساز مشورت کنید.`;
  } else if (interactions.length === 0) {
    summary = `بین ${selected.length} داروی ثبت‌شده در پایگاه داخلی تداخل مهمی یافت نشد. برنامه مصرف روزانه بر اساس بهترین زمان جذب تنظیم شده است.`;
  } else {
    summary = `در بررسی ${selected.length} دارو، ${majorCount} تداخل مهم و ${moderateCount} تداخل نیازمند احتیاط شناسایی شد. لطفاً پیش از تغییر خودسرانه داروها با پزشک یا داروساز مشورت کنید.`;
    if (unknownNames.length > 0) {
      summary += ` همچنین ${unknownList} در پایگاه داخلی نیست و تداخل‌های آن بررسی نشده است.`;
    }
  }

  return {
    interactions,
    schedule,
    spacingTips,
    summary,
    uncheckedDrugNames: unknownNames,
    engineUsed: 'offline',
  };
}
