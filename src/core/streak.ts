// Streak and No-Spend Day domain logic (T11).
//
// A Streak is a projection over which days are closed, never a stored counter
// (ADR-0002). That is what makes it self-healing: closing a past day changes the
// answer the next time it is asked, with nothing to repair.

import { addDays, isValidDay, type LocalDay } from './day';
import { isRefund } from './expense';
import type { Entry } from './types';

export class StreakError extends Error {}

/** What closed a day. See CONTEXT.md § Streak. */
export type DayClosure = 'expense' | 'no-spend';

/** The run of closed days as it stands on a given day. */
export interface Streak {
  /**
   * Consecutive closed days, ending today — or yesterday while today is still
   * open, since a day isn't missed until it is over.
   */
  readonly days: number;
  /** What closed today; `undefined` while the streak still needs it closed. */
  readonly todayClosure: DayClosure | undefined;
}

/** Whether an entry closes its day: only money going out does (CONTEXT.md § Streak). */
function closesDay(entry: Entry): boolean {
  return !isRefund(entry);
}

/** Every closed day. */
function closedDays(
  entries: readonly Entry[],
  noSpendDays: readonly LocalDay[],
): ReadonlySet<LocalDay> {
  return new Set([...noSpendDays, ...entries.filter(closesDay).map((e) => e.day)]);
}

/** What closed `day`, or `undefined` while it is open. */
export function dayClosure(
  entries: readonly Entry[],
  noSpendDays: readonly LocalDay[],
  day: LocalDay,
): DayClosure | undefined {
  // An Expense outranks a mark: money logged later on a No-Spend Day means it
  // wasn't one after all, though the day stays closed either way.
  if (entries.some((e) => e.day === day && closesDay(e))) {
    return 'expense';
  }
  return noSpendDays.includes(day) ? 'no-spend' : undefined;
}

/**
 * Mark a day No-Spend, returning the marked days. Any past day without
 * an Expense is accepted — it is one of the two ways a broken Streak heals — and
 * marking twice is a no-op. Throws on a day that has an Expense.
 * As with `addExpense`, refusing *future* days is a UI concern.
 */
export function markNoSpend(
  entries: readonly Entry[],
  noSpendDays: readonly LocalDay[],
  day: LocalDay,
): readonly LocalDay[] {
  if (!isValidDay(day)) {
    throw new StreakError(`Not a valid YYYY-MM-DD day: ${day}`);
  }
  switch (dayClosure(entries, noSpendDays, day)) {
    case 'expense':
      throw new StreakError(`${day} has an Expense on it, so it was not a No-Spend Day`);
    case 'no-spend':
      return noSpendDays;
    default:
      return [...noSpendDays, day];
  }
}

/** The Streak as of `today`, the device-local day. */
export function streakOn(
  entries: readonly Entry[],
  noSpendDays: readonly LocalDay[],
  today: LocalDay,
): Streak {
  const closed = closedDays(entries, noSpendDays);

  let days = 0;
  let day = closed.has(today) ? today : addDays(today, -1);
  while (closed.has(day)) {
    days += 1;
    day = addDays(day, -1);
  }
  return { days, todayClosure: dayClosure(entries, noSpendDays, today) };
}

/** The length of every unbroken run of closed days, past and present. */
export function streakLengths(
  entries: readonly Entry[],
  noSpendDays: readonly LocalDay[],
): number[] {
  const closed = closedDays(entries, noSpendDays);
  const lengths: number[] = [];
  for (const first of closed) {
    if (closed.has(addDays(first, -1))) {
      continue;
    }
    let length = 1;
    while (closed.has(addDays(first, length))) {
      length += 1;
    }
    lengths.push(length);
  }
  return lengths;
}

/** The best run there has been. Derived like the Streak, so backfilling can grow it. */
export function longestStreak(
  entries: readonly Entry[],
  noSpendDays: readonly LocalDay[],
): number {
  return Math.max(0, ...streakLengths(entries, noSpendDays));
}
