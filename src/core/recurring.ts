// Recurring expense domain logic (T12).
//
// A recurring expense is a prediction, never a ledger entry (ADR-0003): nothing
// here logs anything. What is stored is only what the user decided; schedules,
// prompts and expiry are derived from those decisions and the logged entries.

import { activeCategories } from './category';
import {
  addDays,
  addMonths,
  compareDays,
  daysBetween,
  isValidDay,
  type LocalDay,
} from './day';
import { isRefund } from './expense';
import { merchantKey, namesMerchant } from './rule';
import type { Category, Entry, Expense, ExpenseInput, IdFactory } from './types';

export class RecurringError extends Error {}

/** How often a recurring expense repeats. */
export type Cadence = 'weekly' | 'monthly' | 'yearly';

/** A subscription the user told Kira about. */
export interface DeclaredRecurring {
  readonly id: string;
  readonly merchant: string;
  /** The amount declared; once charges are logged, the latest of them is expected. */
  readonly amountMinor: number;
  readonly categoryId: string;
  readonly cadence: Cadence;
  /** The first day it is expected, which every later one is counted from. */
  readonly firstDay: LocalDay;
}

export type DeclareRecurringInput = Omit<DeclaredRecurring, 'id'>;

/**
 * The charge a decision about a detected recurring expense applies to. Detected
 * ones are derived, so there is no stored record for a decision to point at.
 */
export interface RecurringCharge {
  readonly merchantKey: string;
  readonly amountMinor: number;
}

/** Everything the user has decided about recurring expenses. */
export interface RecurringDecisions {
  readonly declared: readonly DeclaredRecurring[];
  /** Never to be detected again. */
  readonly removed: readonly RecurringCharge[];
  /** Said to be "still active" after expiring, and when. */
  readonly kept: readonly (RecurringCharge & { readonly day: LocalDay })[];
}

/** A user who has decided nothing yet. */
export const NO_RECURRING: RecurringDecisions = { declared: [], removed: [], kept: [] };

/** A predicted charge as it stands on a given day. */
export interface RecurringExpense {
  readonly id: string;
  readonly origin: 'detected' | 'declared';
  readonly merchant: string;
  /** The amount expected, in minor units. */
  readonly amountMinor: number;
  /** The category to log it under; undefined once that category is archived. */
  readonly categoryId: string | undefined;
  readonly cadence: Cadence;
  /**
   * `due` is what Kira prompts for. `expired` is a detected one that went
   * unconfirmed too long to keep prompting; the user can still say it is active.
   */
  readonly status: 'upcoming' | 'due' | 'expired';
  /** The day it is due or next expected. */
  readonly day: LocalDay;
  /**
   * The next few days Kira will prompt if nothing is logged meanwhile, for reminders
   * planned ahead. Today's prompt is not among them.
   */
  readonly promptDays: readonly LocalDay[];
}

/**
 * Each cadence's nominal length, and how many days off schedule a charge may land
 * and still be that period's — billing dates move around weekends and holidays.
 */
const CADENCES: Record<Cadence, { readonly days: number; readonly slack: number }> = {
  weekly: { days: 7, slack: 2 },
  monthly: { days: 30, slack: 4 },
  yearly: { days: 365, slack: 14 },
};

/** The day `periods` cadences from `day`. */
function step(day: LocalDay, cadence: Cadence, periods: number): LocalDay {
  switch (cadence) {
    case 'weekly':
      return addDays(day, periods * 7);
    case 'monthly':
      return addMonths(day, periods);
    case 'yearly':
      return addMonths(day, periods * 12);
  }
}

/** The day that places a charge on a schedule: the prompt's, if it answered one. */
function scheduledDay(charge: Expense): LocalDay {
  return charge.confirms?.day ?? charge.day;
}

/** A cadence counted from an anchor day, which is occurrence 0. */
interface Schedule {
  readonly anchor: LocalDay;
  readonly cadence: Cadence;
}

/** The number of the last occurrence at or before `day`; negative before the anchor. */
function occurrenceBy({ anchor, cadence }: Schedule, day: LocalDay): number {
  let n = Math.floor(daysBetween(anchor, day) / CADENCES[cadence].days);
  while (compareDays(step(anchor, cadence, n), day) > 0) {
    n -= 1;
  }
  while (compareDays(step(anchor, cadence, n + 1), day) <= 0) {
    n += 1;
  }
  return n;
}

/**
 * The occurrence a charge paid for: the last one due by then, or the next if that
 * is within the cadence's slack.
 */
function occurrencePaidBy(schedule: Schedule, charge: Expense): number {
  return occurrenceBy(schedule, addDays(scheduledDay(charge), CADENCES[schedule.cadence].slack));
}

/** How far apart two amounts are, as a share of the larger. */
function amountGap(a: number, b: number): number {
  return Math.abs(a - b) / Math.max(a, b);
}

/** The widest gap at which two amounts could be one subscription, allowing a price rise. */
const SIMILAR_GAP = 0.2;

/** The charges from one merchant that look like the same thing being paid for. */
interface Thread {
  readonly key: string;
  readonly declared: DeclaredRecurring | undefined;
  /** Oldest first. */
  readonly charges: Expense[];
}

/**
 * How far an amount is from the nearest this thread has had — any of them, so one
 * unusual charge doesn't stop the usual amount being recognised.
 */
function gapFrom({ declared, charges }: Thread, amountMinor: number): number {
  const known = charges.map((charge) => charge.amountMinor);
  if (declared) {
    known.push(declared.amountMinor);
  }
  return Math.min(...known.map((amount) => amountGap(amount, amountMinor)));
}

/** The thread whose prompt a charge answered, if it is still being tracked. */
function threadConfirmedBy(threads: readonly Thread[], charge: Expense): Thread | undefined {
  const id = charge.confirms?.recurringId;
  // A detected one is identified by one of its own charges (see `recurringExpenses`).
  return id === undefined
    ? undefined
    : threads.find((t) => t.declared?.id === id || t.charges.some((c) => c.id === id));
}

/**
 * Sort every Expense that names a merchant into threads. Declared ones are there
 * from the start, so their charges are never detected a second time.
 */
function threadsOf(entries: readonly Entry[], decisions: RecurringDecisions): Thread[] {
  const threads: Thread[] = decisions.declared.map((declared) => ({
    key: merchantKey(declared.merchant),
    declared,
    charges: [],
  }));
  const expenses = entries
    .filter((entry): entry is Expense => !isRefund(entry))
    .sort((a, b) => compareDays(scheduledDay(a), scheduledDay(b)));

  for (const charge of expenses) {
    const key = merchantKey(charge.merchant);
    if (key === '') {
      continue;
    }
    const [closest] = threads
      .filter((thread) => thread.key === key)
      .map((thread) => ({ thread, gap: gapFrom(thread, charge.amountMinor) }))
      .filter(({ gap }) => gap <= SIMILAR_GAP)
      .sort((a, b) => a.gap - b.gap);
    const thread = threadConfirmedBy(threads, charge) ?? closest?.thread;
    if (thread) {
      thread.charges.push(charge);
    } else {
      threads.push({ key, declared: undefined, charges: [charge] });
    }
  }
  return threads;
}

/** How many regular charges in a row make a pattern rather than a coincidence. */
const DETECTION_RUN = 3;

/** How many whole periods apart two days are, or 0 if they don't fit the cadence. */
function periodsBetween(from: LocalDay, to: LocalDay, cadence: Cadence): number {
  const { slack } = CADENCES[cadence];
  const periods = occurrenceBy({ anchor: from, cadence }, addDays(to, slack));
  return daysBetween(step(from, cadence, periods), to) <= slack ? periods : 0;
}

/** How many charges in a row may fit no period before a pattern is given up on. */
const STRAY_LIMIT = 2;

/** A stretch of charges one cadence apart; no cadence until there are two. */
interface Pattern {
  readonly cadence: Cadence | undefined;
  readonly run: readonly Expense[];
}

/** Continue an unproven pattern with the next charge, or start over from it. */
function extend({ cadence, run }: Pattern, charge: Expense): Pattern {
  const previous = run[run.length - 1];
  const gap =
    previous &&
    (Object.keys(CADENCES) as Cadence[]).find(
      (c) => periodsBetween(scheduledDay(previous), scheduledDay(charge), c) === 1,
    );
  if (!previous || !gap) {
    return { cadence: undefined, run: [charge] };
  }
  return { cadence: gap, run: gap === cadence ? [...run, charge] : [previous, charge] };
}

/**
 * The regular pattern a thread's charges end in, if any. Until it is established no
 * period may be missed. After that one may be, or a charge may land off schedule,
 * but charges that keep fitting no period start the search over — frequent visits
 * to a shop are not a subscription.
 */
function detectPattern(
  charges: readonly Expense[],
): { readonly cadence: Cadence; readonly run: readonly Expense[] } | undefined {
  let pattern: Pattern = { cadence: undefined, run: [] };
  let strays: Expense[] = [];

  for (const charge of charges) {
    const { cadence, run } = pattern;
    const previous = run[run.length - 1];
    if (previous && scheduledDay(previous) === scheduledDay(charge)) {
      continue;
    }
    if (!previous || !cadence || run.length < DETECTION_RUN) {
      pattern = extend(pattern, charge);
    } else if (periodsBetween(scheduledDay(previous), scheduledDay(charge), cadence) > 0) {
      pattern = { cadence, run: [...run, charge] };
      strays = [];
    } else {
      strays.push(charge);
      if (strays.length === STRAY_LIMIT) {
        pattern = strays.reduce(extend, { cadence: undefined, run: [] });
        strays = [];
      }
    }
  }
  const { cadence, run } = pattern;
  return cadence && run.length >= DETECTION_RUN ? { cadence, run } : undefined;
}

/**
 * The schedule a detected run keeps to. A monthly one is anchored on its most common
 * date (the latest, on a tie), so one late or short-month charge doesn't move it.
 */
function scheduleOf(cadence: Cadence, run: readonly Expense[]): Schedule {
  const days = run.map(scheduledDay).reverse();
  if (cadence !== 'monthly') {
    return { cadence, anchor: days[0]! };
  }
  const timesOnDate = (day: LocalDay) =>
    days.filter((other) => other.slice(8) === day.slice(8)).length;
  return {
    cadence,
    anchor: days.reduce((best, day) => (timesOnDate(day) > timesOnDate(best) ? day : best)),
  };
}

/** Whether a decision was made about this thread's charge, at any price it has had. */
function concerns(decision: RecurringCharge, thread: Thread): boolean {
  return (
    decision.merchantKey === thread.key &&
    gapFrom(thread, decision.amountMinor) <= SIMILAR_GAP
  );
}

/** How many periods in a row may go unconfirmed before a detected one expires. */
const UNCONFIRMED_LIMIT = 2;

/** How many prompts ahead are planned. */
const PROMPTS_AHEAD = 3;

/**
 * Where a schedule stands today. `countedFrom` is the first occurrence that counts
 * towards expiry, or undefined for one that never expires.
 */
function position(
  schedule: Schedule,
  unpaid: number,
  countedFrom: number | undefined,
  today: LocalDay,
): Pick<RecurringExpense, 'status' | 'day' | 'promptDays'> {
  const dayOf = (occurrence: number) => step(schedule.anchor, schedule.cadence, occurrence);
  // An occurrence isn't unconfirmed until the next one comes: it is still being asked about.
  const expiredBy = (occurrence: number) =>
    countedFrom !== undefined && occurrence - countedFrom >= UNCONFIRMED_LIMIT;

  const latest = occurrenceBy(schedule, today);
  const nextPrompt = Math.max(unpaid, latest + 1);
  const promptDays = Array.from({ length: PROMPTS_AHEAD }, (_, i) => nextPrompt + i)
    .filter((occurrence) => !expiredBy(occurrence))
    .map(dayOf);

  if (latest < unpaid) {
    return { status: 'upcoming', day: dayOf(unpaid), promptDays };
  }
  // Only the latest is asked about: one that was ignored stays unlogged.
  return { status: expiredBy(latest) ? 'expired' : 'due', day: dayOf(latest), promptDays };
}

function declaredExpense(
  declared: DeclaredRecurring,
  charges: readonly Expense[],
  today: LocalDay,
): RecurringExpense {
  const { id, merchant, cadence, firstDay } = declared;
  const schedule = { cadence, anchor: firstDay };
  // Charges from before the first day say nothing about what was declared since.
  const last = charges.filter((charge) => occurrencePaidBy(schedule, charge) >= 0).pop();
  const { amountMinor, categoryId } = last ?? declared;
  const unpaid = last ? occurrencePaidBy(schedule, last) + 1 : 0;
  return {
    id,
    origin: 'declared',
    merchant,
    amountMinor,
    categoryId,
    cadence,
    ...position(schedule, unpaid, undefined, today),
  };
}

function detectedExpense(
  thread: Thread,
  decisions: RecurringDecisions,
  today: LocalDay,
): RecurringExpense | undefined {
  const pattern = detectPattern(thread.charges);
  const last = thread.charges[thread.charges.length - 1];
  if (!pattern || !last || decisions.removed.some((charge) => concerns(charge, thread))) {
    return undefined;
  }
  const { cadence, run } = pattern;
  const schedule = scheduleOf(cadence, run);
  const unpaid = occurrencePaidBy(schedule, last) + 1;
  // Saying it is still active starts the count afresh, from the occurrence then open.
  const kept = decisions.kept
    .filter((charge) => concerns(charge, thread))
    .map((charge) => occurrenceBy(schedule, charge.day));
  return {
    // Stable for as long as the pattern holds, and what a confirmation refers to.
    id: run[0]!.id,
    origin: 'detected',
    merchant: last.merchant,
    amountMinor: last.amountMinor,
    categoryId: last.categoryId,
    cadence,
    ...position(schedule, unpaid, Math.max(unpaid, ...kept), today),
  };
}

/** Every recurring expense as it stands on `today`, soonest first and expired last. */
export function recurringExpenses(
  entries: readonly Entry[],
  decisions: RecurringDecisions,
  categories: readonly Category[],
  today: LocalDay,
): RecurringExpense[] {
  const active = activeCategories(categories);
  return threadsOf(entries, decisions)
    .map((thread) =>
      thread.declared
        ? declaredExpense(thread.declared, thread.charges, today)
        : detectedExpense(thread, decisions, today),
    )
    .filter((recurring) => recurring !== undefined)
    .map((recurring) => ({
      ...recurring,
      categoryId: active.find((category) => category.id === recurring.categoryId)?.id,
    }))
    .sort(
      (a, b) =>
        Number(a.status === 'expired') - Number(b.status === 'expired') ||
        compareDays(a.day, b.day),
    );
}

/**
 * Declare a subscription. Declaring the same charge at the same cadence again
 * replaces it; anything else from the merchant is a subscription of its own.
 */
export function declareRecurring(
  decisions: RecurringDecisions,
  input: DeclareRecurringInput,
  makeId: IdFactory,
): RecurringDecisions {
  const merchant = input.merchant.trim();
  const key = merchantKey(merchant);
  if (!namesMerchant(merchant)) {
    throw new RecurringError('A recurring expense needs a merchant to be recognised by');
  }
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new RecurringError(
      `Amount must be a whole number of minor units above zero, got ${input.amountMinor}`,
    );
  }
  if (input.categoryId.trim() === '') {
    throw new RecurringError('A recurring expense must belong to a category');
  }
  if (!isValidDay(input.firstDay)) {
    throw new RecurringError(`Not a valid YYYY-MM-DD day: ${input.firstDay}`);
  }
  const others = decisions.declared.filter(
    (d) =>
      merchantKey(d.merchant) !== key ||
      d.amountMinor !== input.amountMinor ||
      d.cadence !== input.cadence,
  );
  return { ...decisions, declared: [...others, { ...input, merchant, id: makeId() }] };
}

/** What a decision about `recurring` is remembered against. */
function chargeOf({ merchant, amountMinor }: RecurringExpense): RecurringCharge {
  return { merchantKey: merchantKey(merchant), amountMinor };
}

/**
 * Stop tracking a recurring expense; its Expenses stay. The charge is remembered as
 * removed, or the same Expenses would only be detected again.
 */
export function removeRecurring(
  decisions: RecurringDecisions,
  recurring: RecurringExpense,
): RecurringDecisions {
  return {
    ...decisions,
    declared: decisions.declared.filter((d) => d.id !== recurring.id),
    removed: [...decisions.removed, chargeOf(recurring)],
  };
}

/** Say that an expired recurring expense is still active, as of `today`. */
export function keepRecurring(
  decisions: RecurringDecisions,
  recurring: RecurringExpense,
  today: LocalDay,
): RecurringDecisions {
  return { ...decisions, kept: [...decisions.kept, { ...chargeOf(recurring), day: today }] };
}

/**
 * The Expense that confirming a prompt logs. Dated the day it was due, not the day
 * it was confirmed: that is when the money went out.
 */
export function confirmRecurring(recurring: RecurringExpense): ExpenseInput {
  if (recurring.categoryId === undefined) {
    throw new RecurringError(`${recurring.merchant} needs a category before it can be logged`);
  }
  return {
    amountMinor: recurring.amountMinor,
    categoryId: recurring.categoryId,
    merchant: recurring.merchant,
    day: recurring.day,
    source: 'recurring-confirmed',
    confirms: { recurringId: recurring.id, day: recurring.day },
  };
}
