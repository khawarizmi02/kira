// Public API of the pure, framework-agnostic `core` domain module.
//
// Everything the app (UI, persistence, notifications) depends on comes from
// here. Tests exercise external behavior through this surface only — never
// private helpers or storage format (see PRD/spec § Testing Decisions).

export type {
  Budget,
  CategorizationRule,
  Category,
  CaptureSource,
  ConfirmedPrompt,
  Cycle,
  Entry,
  Expense,
  ExpenseInput,
  IdFactory,
  Refund,
  RefundInput,
} from './types';

export type { LocalDay } from './day';

export {
  DEFAULT_CATEGORY_SEEDS,
  CategoryError,
  seedDefaultCategories,
  addCategory,
  renameCategory,
  updateCategoryAppearance,
  archiveCategory,
  unarchiveCategory,
  activeCategories,
  findCategory,
} from './category';

export { guessCategory, learnCategory, namesMerchant } from './rule';

export type { DayGroup } from './expense';

export {
  ExpenseError,
  addExpense,
  addRefund,
  isRefund,
  spendOf,
  spentOn,
  spentInCycle,
  spentInCycleByCategory,
  entriesInCycleByCategory,
  groupByDay,
  recentEntries,
} from './expense';

export type {
  BudgetSummary,
  CappedCategoryBudget,
  CategoryBudget,
  TrackedOnlyCategoryBudget,
} from './budget';

export {
  BudgetError,
  findBudget,
  setCap,
  setCaps,
  clearCap,
  safePerDay,
  categoryBudgets,
  budgetSummary,
  topBudgets,
} from './budget';

export type { Forecast } from './forecast';

export { forecastFor, forecasts } from './forecast';

export type { Alert, AlertRecord, AlertThreshold, SaveFeedback } from './alert';

export {
  ALERT_THRESHOLDS,
  announcements,
  dueAlerts,
  hasFired,
  recordAlerts,
  saveFeedback,
} from './alert';

export type { DayClosure, Streak } from './streak';

export { StreakError, dayClosure, longestStreak, markNoSpend, streakOn } from './streak';

export type { Badge, BadgeFacts, BadgeId, CycleCaps } from './badge';

export { badges, recordCaps } from './badge';

export type {
  Cadence,
  DeclareRecurringInput,
  DeclaredRecurring,
  RecurringCharge,
  RecurringDecisions,
  RecurringExpense,
} from './recurring';

export {
  NO_RECURRING,
  RecurringError,
  confirmRecurring,
  declareRecurring,
  keepRecurring,
  recurringExpenses,
  removeRecurring,
} from './recurring';

export {
  DEFAULT_CYCLE_START_DAY,
  CycleError,
  isValidCycleStartDay,
  clampsInShortMonths,
  currentCycle,
  containsDay,
  cycleLength,
  daysElapsed,
  daysRemaining,
} from './cycle';

export { toLocalDay, fromLocalDay, addDays } from './day';

export { MAX_AMOUNT_MINOR, MINOR_UNITS_PER_MAJOR } from './money';

/** Semantic version of the core public API. */
export const CORE_VERSION = '0.11.0';
