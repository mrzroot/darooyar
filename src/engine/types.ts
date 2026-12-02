export type TimeSlot = 'fasting' | 'morning' | 'noon' | 'evening' | 'night';

export type MealTiming =
  | 'before_meal'
  | 'with_or_after_meal'
  | 'empty_stomach_morning'
  | 'bedtime'
  | 'anytime';

export type InteractionSeverity = 'major' | 'moderate' | 'minor';

export interface Drug {
  id: string;
  faName: string;
  enName: string;
  aliases: string[];
  categoryFa: string;
  defaultTimesPerDay: 1 | 2 | 3;
  defaultSlots: TimeSlot[];
  mealTiming: MealTiming;
  mealNoteFa: string;
  keyWarningFa?: string;
}

export interface DrugInteraction {
  id: string;
  drugs: [string, string];
  drugNamesFa?: [string, string];
  severity: InteractionSeverity;
  titleFa: string;
  mechanismFa: string;
  actionFa: string;
  source: 'offline' | 'gemini';
}

export interface SelectedDrug {
  id: string;
  drugId?: string;
  faName: string;
  enName?: string;
  timesPerDay: 1 | 2 | 3;
  dosageNote?: string;
}

export interface ScheduleSlotItem {
  id: string;
  faName: string;
  enName?: string;
  dosageNote?: string;
  mealNoteFa: string;
  badgeFa?: string;
}

export interface AnalysisReport {
  interactions: DrugInteraction[];
  schedule: Record<TimeSlot, ScheduleSlotItem[]>;
  spacingTips: string[];
  summary: string;
  /** Selected drugs the offline rules could not check (not in the local database). */
  uncheckedDrugNames: string[];
  engineUsed: 'offline' | 'hybrid';
}
