// T13: Badges — a fixed set, awarded from the Streak and budget adherence.
//
// Exercised through the `core` public API only.

import {
  addDays,
  addExpense,
  addRefund,
  archiveCategory,
  badges,
  currentCycle,
  recordCaps,
  setCap,
  type BadgeFacts,
  type BadgeId,
  type Budget,
  type Category,
  type CycleCaps,
  type Entry,
  type LocalDay,
} from '..';
import { makeCounterIds } from './helpers';

const makeId = makeCounterIds('e');

const NOTHING: BadgeFacts = {
  entries: [],
  noSpendDays: [],
  cycleCaps: [],
  today: '2026-08-10',
};

function spend(
  entries: readonly Entry[],
  day: LocalDay,
  amountMinor = 1_000,
  categoryId = 'cat-dining',
): Entry[] {
  return addExpense(entries, { amountMinor, categoryId, day }, makeId);
}

/** `count` days in a row, from `first`. */
function run(first: LocalDay, count: number): LocalDay[] {
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}

function timesEarned(id: BadgeId, facts: Partial<BadgeFacts>): number | undefined {
  return badges({ ...NOTHING, ...facts }).find((b) => b.id === id)?.timesEarned;
}

describe('the badge set', () => {
  it('is shown whole, all of it locked, before anything is logged', () => {
    expect(badges(NOTHING)).toEqual([
      { id: 'first-expense', kind: 'one-time', timesEarned: 0 },
      { id: 'first-no-spend-day', kind: 'one-time', timesEarned: 0 },
      { id: 'first-7-day-streak', kind: 'one-time', timesEarned: 0 },
      { id: 'streak-7', kind: 'repeatable', timesEarned: 0 },
      { id: 'streak-30', kind: 'repeatable', timesEarned: 0 },
      { id: 'streak-100', kind: 'repeatable', timesEarned: 0 },
      { id: 'under-every-cap', kind: 'repeatable', timesEarned: 0 },
    ]);
  });
});

describe('one-time trophies', () => {
  it('awards the first Expense once, however many follow', () => {
    const one = spend([], '2026-08-09');
    expect(timesEarned('first-expense', { entries: one })).toBe(1);
    expect(timesEarned('first-expense', { entries: spend(one, '2026-08-10') })).toBe(1);
  });

  it('does not take a Refund for a first Expense', () => {
    const entries = addRefund(
      [],
      { amountMinor: 500, categoryId: 'cat-dining', day: '2026-08-09' },
      makeId,
    );
    expect(timesEarned('first-expense', { entries })).toBe(0);
  });

  it('keeps the first No-Spend Day after an Expense lands on that day', () => {
    const noSpendDays = ['2026-08-09'];
    expect(timesEarned('first-no-spend-day', { noSpendDays })).toBe(1);
    const entries = spend([], '2026-08-09');
    expect(timesEarned('first-no-spend-day', { noSpendDays, entries })).toBe(1);
  });

  it('awards the first 7-day streak on the 7th day, once', () => {
    expect(timesEarned('first-7-day-streak', { noSpendDays: run('2026-01-01', 6) })).toBe(0);
    expect(timesEarned('first-7-day-streak', { noSpendDays: run('2026-01-01', 7) })).toBe(1);
    expect(timesEarned('first-7-day-streak', { noSpendDays: run('2026-01-01', 30) })).toBe(1);
  });
});

describe('streak milestones', () => {
  it.each([
    ['streak-7', 7],
    ['streak-30', 30],
    ['streak-100', 100],
  ] as const)('awards %s at %i closed days in a row', (id, days) => {
    expect(timesEarned(id, { noSpendDays: run('2026-01-01', days - 1) })).toBe(0);
    expect(timesEarned(id, { noSpendDays: run('2026-01-01', days) })).toBe(1);
  });

  it('are earned again by a later streak, and by carrying on', () => {
    const broken = [...run('2026-01-01', 7), ...run('2026-02-01', 7)];
    expect(timesEarned('streak-7', { noSpendDays: broken })).toBe(2);
    expect(timesEarned('streak-7', { noSpendDays: run('2026-01-01', 14) })).toBe(2);
  });

  it('are not added up across a gap', () => {
    const broken = [...run('2026-01-01', 4), ...run('2026-01-06', 4)];
    expect(timesEarned('streak-7', { noSpendDays: broken })).toBe(0);
  });

  it('are never lost by filling the gap between two streaks', () => {
    const broken = [...run('2026-01-01', 7), ...run('2026-01-09', 7)];
    expect(timesEarned('streak-7', { noSpendDays: broken })).toBe(2);
    expect(timesEarned('streak-7', { noSpendDays: [...broken, '2026-01-08'] })).toBe(2);
  });
});

describe('under every cap', () => {
  const category = (id: string): Category => ({
    id,
    name: id,
    icon: 'cart',
    color: 'categoryGreen',
    archived: false,
    seeded: true,
  });
  const categories = [category('cat-dining'), category('cat-bills')];
  const caps = setCap(setCap([], 'cat-dining', 10_000), 'cat-bills', 20_000);

  /** The caps as recorded on `today`, for a payday on the 1st. */
  const record = (
    history: readonly CycleCaps[],
    today: LocalDay,
    budgets: readonly Budget[] = caps,
    from: readonly Category[] = categories,
    startDay = 1,
  ) => recordCaps(history, from, budgets, currentCycle(startDay, today), today);

  const july = record([], '2026-07-15');
  const underEveryCap = (facts: Partial<BadgeFacts>) =>
    timesEarned('under-every-cap', { cycleCaps: july, ...facts });

  it('is earned once the Cycle has ended, not during it', () => {
    const entries = spend([], '2026-07-10', 9_999);
    expect(underEveryCap({ entries, today: '2026-07-31' })).toBe(0);
    expect(underEveryCap({ entries, today: '2026-08-01' })).toBe(1);
  });

  it('is missed when any one category reaches its cap', () => {
    const entries = spend(spend([], '2026-07-10', 10_000), '2026-07-10', 5, 'cat-bills');
    expect(underEveryCap({ entries })).toBe(0);
  });

  it('ignores tracked-only spending and spending in other Cycles', () => {
    const tracked = spend(spend([], '2026-07-10'), '2026-07-10', 900_000, 'cat-other');
    expect(underEveryCap({ entries: spend(tracked, '2026-08-01', 900_000) })).toBe(1);
  });

  it('counts a Refund that came back in the same Cycle', () => {
    const entries = addRefund(
      spend([], '2026-07-10', 10_500),
      { amountMinor: 1_000, categoryId: 'cat-dining', day: '2026-07-20' },
      makeId,
    );
    expect(underEveryCap({ entries })).toBe(1);
  });

  it('needs at least one cap', () => {
    const entries = spend([], '2026-07-10');
    expect(underEveryCap({ entries, cycleCaps: record([], '2026-07-15', []) })).toBe(0);
  });

  it('needs a closed day in the Cycle: not using Kira is not a budget kept', () => {
    expect(underEveryCap({ entries: spend([], '2026-08-02') })).toBe(0);
    expect(underEveryCap({ noSpendDays: ['2026-07-10'] })).toBe(1);
  });

  it('is earned again by each qualifying Cycle', () => {
    const cycleCaps = record(record(july, '2026-08-03'), '2026-09-03');
    const entries = ['2026-07-10', '2026-08-10', '2026-09-10'].reduce<Entry[]>(
      (list, day) => spend(list, day),
      [],
    );
    expect(underEveryCap({ entries, cycleCaps, today: '2026-10-01' })).toBe(3);
  });

  it('judges a Cycle by the caps it ended with, whatever they are changed to later', () => {
    const entries = spend([], '2026-07-10', 9_000);
    const tighter = setCap(caps, 'cat-dining', 1_000);
    expect(underEveryCap({ entries, cycleCaps: record(july, '2026-08-03', tighter) })).toBe(1);
    expect(underEveryCap({ entries, cycleCaps: record(july, '2026-07-31', tighter) })).toBe(0);
  });

  it('leaves out a category archived before the Cycle ended', () => {
    const entries = spend([], '2026-07-10', 50_000);
    const archived = archiveCategory(categories, 'cat-dining');
    const cycleCaps = record(july, '2026-07-20', caps, archived);
    expect(underEveryCap({ entries, cycleCaps })).toBe(1);
  });

  it('keeps the Cycles already ended when the payday changes, but never counts a day twice', () => {
    const entries = ['2026-07-10', '2026-08-02', '2026-08-30'].reduce<Entry[]>(
      (list, day) => spend(list, day),
      [],
    );
    // On 3 Aug the payday moves to the 25th: the Cycle is now 25 Jul – 24 Aug, which
    // shares its first week with the July Cycle.
    const moved = record(record(july, '2026-08-03'), '2026-08-03', caps, categories, 25);
    expect(underEveryCap({ entries, cycleCaps: moved, today: '2026-08-24' })).toBe(1);
    expect(underEveryCap({ entries, cycleCaps: moved, today: '2026-08-25' })).toBe(1);
    const next = record(moved, '2026-08-25', caps, categories, 25);
    expect(underEveryCap({ entries, cycleCaps: next, today: '2026-09-25' })).toBe(2);
  });

  it('can be earned by backfilling Cycles Kira was not opened in, by the caps left standing', () => {
    // Last opened in July, then not until October, when the caps are tightened.
    const tighter = setCap(caps, 'cat-dining', 500);
    const cycleCaps = record(july, '2026-10-05', tighter);
    const august = spend([], '2026-08-10');
    expect(underEveryCap({ entries: august, cycleCaps, today: '2026-10-05' })).toBe(1);
    const both = spend(august, '2026-09-10');
    expect(underEveryCap({ entries: both, cycleCaps, today: '2026-10-05' })).toBe(2);
  });
});
