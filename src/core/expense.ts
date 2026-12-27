// Expense (T3) and Refund (T10) domain logic.
//
// Pure functions over an immutable `Entry[]`, in the same shape as the
// Category module: each mutating function returns a new array and ids come from
// an injected IdFactory.

import { containsDay } from './cycle';
import { compareDays, isValidDay, type LocalDay } from './day';
import type { Cycle, Entry, Expense, ExpenseInput, IdFactory, Refund, RefundInput } from './types';

export class ExpenseError extends Error {}

/** One day's entries and their total, as History renders them. */
export interface DayGroup {
  readonly day: LocalDay;
  /** Expenses less Refunds, in minor units; negative when more came back. */
  readonly total: number;
  /** The day's entries, most recently logged first. */
  readonly entries: readonly Entry[];
}

function validateAmount(amountMinor: number): number {
  if (!Number.isFinite(amountMinor) || !Number.isInteger(amountMinor)) {
    throw new ExpenseError(`Amount must be a whole number of minor units, got ${amountMinor}`);
  }
  // Both kinds of Entry are single-signed: money coming back is a Refund, never a
  // negative Expense (see CONTEXT.md § Refund).
  if (amountMinor <= 0) {
    throw new ExpenseError(`Amount must be greater than zero, got ${amountMinor}`);
  }
  return amountMinor;
}

function validateCategoryId(categoryId: string): string {
  const trimmed = categoryId.trim();
  if (trimmed.length === 0) {
    throw new ExpenseError('An entry must belong to a category');
  }
  return trimmed;
}

function validateDay(day: string): LocalDay {
  if (!isValidDay(day)) {
    throw new ExpenseError(`Not a valid YYYY-MM-DD day: ${day}`);
  }
  return day;
}

/**
 * Log an expense. Returns a new list with it appended — appended, because list
 * order is capture order, which is what "recent" means on Home.
 *
 * Any past `day` is accepted: back-dating is a first-class action (it is how a
 * broken Streak self-heals, see ADR-0002). Refusing *future* days is a UI
 * concern; the core has no clock to compare against.
 */
export function addExpense<E extends Entry>(
  entries: readonly E[],
  input: ExpenseInput,
  makeId: IdFactory,
): (E | Expense)[] {
  const expense: Expense = {
    id: makeId(),
    amountMinor: validateAmount(input.amountMinor),
    categoryId: validateCategoryId(input.categoryId),
    merchant: input.merchant?.trim() ?? '',
    note: input.note?.trim() ?? '',
    day: validateDay(input.day),
    source: input.source ?? 'manual',
    ...(input.confirms && { confirms: input.confirms }),
  };
  return [...entries, expense];
}

/**
 * Log a refund. Returns a new list with it appended; every Expense already in the
 * list is left exactly as it was (ADR-0004).
 */
export function addRefund(
  entries: readonly Entry[],
  input: RefundInput,
  makeId: IdFactory,
): Entry[] {
  const refund: Refund = {
    kind: 'refund',
    id: makeId(),
    amountMinor: validateAmount(input.amountMinor),
    categoryId: validateCategoryId(input.categoryId),
    note: input.note?.trim() ?? '',
    day: validateDay(input.day),
  };
  return [...entries, refund];
}

/** Whether an entry is money that came back rather than money spent. */
export function isRefund(entry: Entry): entry is Refund {
  return 'kind' in entry;
}

/**
 * What an entry adds to spend, in minor units: negative for a Refund. The one
 * place a Refund's sign is applied, so a row and its total can't disagree.
 */
export function spendOf(entry: Entry): number {
  return isRefund(entry) ? -entry.amountMinor : entry.amountMinor;
}

/**
 * What a set of entries comes to, in minor units: Expenses less Refunds.
 * Deliberately unclamped — a total goes negative when more came back than went
 * out (ADR-0004).
 */
function totalOf(entries: readonly Entry[]): number {
  return entries.reduce((total, e) => total + spendOf(e), 0);
}

/** Total spent on one day, in minor units. Home's "spent today". */
export function spentOn(entries: readonly Entry[], day: LocalDay): number {
  return totalOf(entries.filter((e) => e.day === day));
}

/**
 * Total spent inside a Cycle, in minor units — the dashboard's "this Cycle"
 * number.
 *
 * Cycle-scoped, never calendar-month-scoped: the window comes from the user's
 * payday (see ADR-0001), so this is the only spend total the dashboard shows.
 */
export function spentInCycle(entries: readonly Entry[], cycle: Cycle): number {
  return totalOf(entries.filter((e) => containsDay(cycle, e.day)));
}

/**
 * Total spent against one category inside a Cycle, in minor units — the number
 * every Budget bar, percent and category total is measured from.
 */
export function spentInCycleByCategory(
  entries: readonly Entry[],
  cycle: Cycle,
  categoryId: string,
): number {
  return totalOf(
    entries.filter((e) => e.categoryId === categoryId && containsDay(cycle, e.day)),
  );
}

/**
 * One category's entries inside a Cycle, most recently logged first — the
 * list the category detail overlay shows.
 */
export function entriesInCycleByCategory(
  entries: readonly Entry[],
  cycle: Cycle,
  categoryId: string,
): Entry[] {
  return entries
    .filter((e) => e.categoryId === categoryId && containsDay(cycle, e.day))
    .reverse();
}

/**
 * Group entries into days with per-day totals, newest day first — History's
 * shape. Days are ordered by calendar date rather than capture order so a
 * back-dated entry lands in its own day rather than at the top of the list.
 */
export function groupByDay(entries: readonly Entry[]): DayGroup[] {
  const byDay = new Map<LocalDay, Entry[]>();
  for (const entry of entries) {
    const existing = byDay.get(entry.day);
    if (existing) {
      // Unshift so each day reads most-recently-logged first.
      existing.unshift(entry);
    } else {
      byDay.set(entry.day, [entry]);
    }
  }

  return [...byDay.entries()]
    .sort(([a], [b]) => compareDays(b, a))
    .map(([day, dayEntries]) => ({
      day,
      total: totalOf(dayEntries),
      entries: dayEntries,
    }));
}

/**
 * The most recently logged entries, newest first — Home's "recent" list. This
 * is capture order, not date order: an entry back-dated to last week was still
 * the last thing the user logged.
 */
export function recentEntries(entries: readonly Entry[], limit: number): Entry[] {
  if (limit <= 0) {
    return [];
  }
  return entries.slice(-limit).reverse();
}
