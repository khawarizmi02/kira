// Badge domain logic (T13) — a fixed, curated set (CONTEXT.md § Badge).
//
// Badges are derived from the logged facts, like the Streak (ADR-0002), so nothing
// records that one was awarded. The one fact that has to be kept for them is which
// caps a Cycle had: a Budget is a standing limit with no history, and changing one
// today must not re-judge the Cycles already ended.
//
// That record includes the Cycle's boundaries, which ADR-0001 otherwise derives from
// the payday: moving the payday must not redraw an ended Cycle either.

import { activeCategories } from './category';
import { containsDay, currentCycle } from './cycle';
import { addDays, compareDays, type LocalDay } from './day';
import { isRefund, spentInCycleByCategory } from './expense';
import { streakLengths } from './streak';
import type { Budget, Category, Cycle, Entry } from './types';

export type BadgeId =
  | 'first-expense'
  | 'first-no-spend-day'
  | 'first-7-day-streak'
  | 'streak-7'
  | 'streak-30'
  | 'streak-100'
  | 'under-every-cap';

export interface Badge {
  readonly id: BadgeId;
  readonly kind: 'one-time' | 'repeatable';
  /** `0` while locked; never more than 1 for a one-time trophy. */
  readonly timesEarned: number;
}

/** The caps in force in one Cycle — once it has ended, the ones it ended with. */
export interface CycleCaps {
  readonly cycle: Cycle;
  readonly budgets: readonly Budget[];
}

/** Everything Badges are awarded from. */
export interface BadgeFacts {
  readonly entries: readonly Entry[];
  readonly noSpendDays: readonly LocalDay[];
  /** What `recordCaps` has kept. */
  readonly cycleCaps: readonly CycleCaps[];
  /** The device-local day. */
  readonly today: LocalDay;
}

function hasEnded(cycle: Cycle, today: LocalDay): boolean {
  return compareDays(cycle.end, today) < 0;
}

/**
 * Note the caps in force for the current `cycle`. Run on every change to them, so
 * that a Cycle's record is left holding the caps it ended with.
 *
 * Any other record that hasn't ended is one the payday has since moved away from,
 * so the current Cycle replaces it. Cycles that came and went since the last record
 * had the caps it holds: nobody was there to change them.
 */
export function recordCaps(
  history: readonly CycleCaps[],
  categories: readonly Category[],
  budgets: readonly Budget[],
  cycle: Cycle,
  today: LocalDay,
): CycleCaps[] {
  const active = new Set(activeCategories(categories).map((c) => c.id));
  const ended = history.filter((record) => hasEnded(record.cycle, today));
  const last = ended[ended.length - 1];
  if (last) {
    let missed = currentCycle(cycle.startDay, addDays(last.cycle.end, 1));
    while (compareDays(missed.end, cycle.start) < 0) {
      ended.push({ cycle: missed, budgets: last.budgets });
      missed = currentCycle(cycle.startDay, addDays(missed.end, 1));
    }
  }
  return [
    ...ended,
    { cycle, budgets: budgets.filter((b) => active.has(b.categoryId)) },
  ];
}

/** Whether a Cycle was used, had caps, and ended with every one of them unreached. */
function keptUnderEveryCap(
  { cycle, budgets }: CycleCaps,
  { entries, noSpendDays, today }: BadgeFacts,
): boolean {
  const used =
    noSpendDays.some((day) => containsDay(cycle, day)) ||
    entries.some((e) => !isRefund(e) && containsDay(cycle, e.day));
  return (
    hasEnded(cycle, today) &&
    used &&
    budgets.length > 0 &&
    // Strictly under: reaching the cap is what the 100% Alert calls over budget.
    budgets.every((b) => spentInCycleByCategory(entries, cycle, b.categoryId) < b.capMinor)
  );
}

/**
 * How many Cycles were kept under every cap. Changing the payday can leave Cycles that
 * overlap; of those only the first counts, so no day's restraint is rewarded twice.
 */
function cyclesUnderEveryCap(facts: BadgeFacts): number {
  let times = 0;
  let countedTo: LocalDay | undefined;
  for (const record of facts.cycleCaps) {
    const overlaps =
      countedTo !== undefined && compareDays(record.cycle.start, countedTo) <= 0;
    if (!overlaps && keptUnderEveryCap(record, facts)) {
      times += 1;
      countedTo = record.cycle.end;
    }
  }
  return times;
}

function trophy(id: BadgeId, earned: boolean): Badge {
  return { id, kind: 'one-time', timesEarned: earned ? 1 : 0 };
}

function repeatable(id: BadgeId, timesEarned: number): Badge {
  return { id, kind: 'repeatable', timesEarned };
}

/** The whole set in display order, locked Badges included. */
export function badges(facts: BadgeFacts): Badge[] {
  const { entries, noSpendDays } = facts;
  const streaks = streakLengths(entries, noSpendDays);
  // Every `days` in a row earns it again, rather than once per streak: joining two
  // streaks by filling the gap must not cost a milestone already earned.
  const milestone = (days: number) =>
    streaks.reduce((times, length) => times + Math.floor(length / days), 0);

  return [
    trophy('first-expense', entries.some((e) => !isRefund(e))),
    // The mark itself earns it, even if an Expense is later logged on that day.
    trophy('first-no-spend-day', noSpendDays.length > 0),
    trophy('first-7-day-streak', streaks.some((length) => length >= 7)),
    repeatable('streak-7', milestone(7)),
    repeatable('streak-30', milestone(30)),
    repeatable('streak-100', milestone(100)),
    repeatable('under-every-cap', cyclesUnderEveryCap(facts)),
  ];
}
