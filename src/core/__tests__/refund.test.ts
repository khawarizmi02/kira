// T10: Refunds — standalone dated category credits (ADR-0004).
//
// Exercised through the `core` public API only.

import {
  ExpenseError,
  addExpense,
  addRefund,
  categoryBudgets,
  currentCycle,
  dueAlerts,
  entriesInCycleByCategory,
  groupByDay,
  recentEntries,
  recordAlerts,
  seedDefaultCategories,
  setCap,
  spentInCycle,
  spentInCycleByCategory,
  spentOn,
  type AlertRecord,
  type Entry,
  type RefundInput,
} from '..';
import { makeCounterIds } from './helpers';

const REFUND: RefundInput = {
  amountMinor: 5_000,
  categoryId: 'cat-shopping',
  day: '2026-08-26',
};

describe('addRefund', () => {
  it('records a dated credit: amount, category, date and note', () => {
    expect(addRefund([], { ...REFUND, note: ' shoes went back ' }, makeCounterIds('r'))).toEqual([
      {
        kind: 'refund',
        id: 'r1',
        amountMinor: 5_000,
        categoryId: 'cat-shopping',
        day: '2026-08-26',
        note: 'shoes went back',
      },
    ]);
  });

  it('leaves the original Expense untouched', () => {
    const bought = addExpense(
      [],
      { amountMinor: 5_000, categoryId: 'cat-shopping', day: '2026-08-10' },
      makeCounterIds('e'),
    );
    const before = structuredClone(bought);

    const after = addRefund(bought, REFUND, makeCounterIds('r'));

    expect(bought).toEqual(before);
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(before[0]);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('rejects %p as an amount', (amountMinor) => {
    expect(() => addRefund([], { ...REFUND, amountMinor }, makeCounterIds())).toThrow(ExpenseError);
  });

  it('rejects a missing category', () => {
    expect(() => addRefund([], { ...REFUND, categoryId: ' ' }, makeCounterIds())).toThrow(
      ExpenseError,
    );
  });

  it('rejects a day that is not a real calendar date', () => {
    expect(() => addRefund([], { ...REFUND, day: '2026-02-30' }, makeCounterIds())).toThrow(
      ExpenseError,
    );
  });
});

describe('a refund in its Cycle', () => {
  const august = currentCycle(25, '2026-08-10'); // 25 Jul – 24 Aug.
  const september = currentCycle(25, '2026-08-26'); // 25 Aug – 24 Sep.
  const categories = seedDefaultCategories(makeCounterIds('cat'));
  const shopping = categories[0]!;
  const dining = categories[1]!;

  // RM 200 of shopping in August; in September RM 50 of it comes back, and RM 30
  // of shopping and RM 12 of dining are bought.
  const entries = [
    ...addExpense(
      [],
      { amountMinor: 20_000, categoryId: shopping.id, day: '2026-08-10' },
      () => 'e1',
    ),
    ...addRefund([], { amountMinor: 5_000, categoryId: shopping.id, day: '2026-08-26' }, () => 'r1'),
    ...addExpense(
      [],
      { amountMinor: 3_000, categoryId: shopping.id, day: '2026-08-27' },
      () => 'e2',
    ),
    ...addExpense([], { amountMinor: 1_200, categoryId: dining.id, day: '2026-08-27' }, () => 'e3'),
  ];

  it('leaves the Cycle of the original purchase as it was', () => {
    expect(spentInCycleByCategory(entries, august, shopping.id)).toBe(20_000);
    expect(spentInCycle(entries, august)).toBe(20_000);
  });

  it('takes the category below zero when refunds exceed purchases', () => {
    expect(spentInCycleByCategory(entries, september, shopping.id)).toBe(-2_000);
  });

  it('credits only its own category', () => {
    expect(spentInCycleByCategory(entries, september, dining.id)).toBe(1_200);
  });

  it('can take the whole Cycle below zero', () => {
    expect(spentInCycle(entries, september)).toBe(-800);
  });

  it('reports a capped category below zero without clamping it', () => {
    const [view] = categoryBudgets(
      categories,
      setCap([], shopping.id, 10_000),
      entries,
      september,
    );
    expect(view).toMatchObject({
      spentMinor: -2_000,
      percent: -20,
      remainingMinor: 12_000,
      overMinor: 0,
    });
  });
});

describe('a refund among the logged entries', () => {
  // The refund is logged between two purchases, on the same day as the first.
  const entries = [
    ...addExpense([], { amountMinor: 1_000, categoryId: 'cat-a', day: '2026-08-26' }, () => 'e1'),
    ...addRefund([], { amountMinor: 4_000, categoryId: 'cat-a', day: '2026-08-26' }, () => 'r1'),
    ...addExpense([], { amountMinor: 700, categoryId: 'cat-a', day: '2026-08-27' }, () => 'e2'),
  ];

  it('comes off the total of the day the money came back', () => {
    expect(spentOn(entries, '2026-08-26')).toBe(-3_000);
    expect(spentOn(entries, '2026-08-27')).toBe(700);
  });

  it('is listed under its day in History, and counted in that day’s total', () => {
    const [, day] = groupByDay(entries);
    expect(day?.total).toBe(-3_000);
    expect(day?.entries.map((e) => e.id)).toEqual(['r1', 'e1']);
  });

  it('keeps its place in capture order among recent entries', () => {
    expect(recentEntries(entries, 2).map((e) => e.id)).toEqual(['e2', 'r1']);
  });

  it('is one of its category’s entries for the Cycle', () => {
    const cycle = currentCycle(25, '2026-08-26');
    expect(entriesInCycleByCategory(entries, cycle, 'cat-a').map((e) => e.id)).toEqual([
      'e2',
      'r1',
      'e1',
    ]);
  });
});

describe('a refund on a category that has been warned about', () => {
  it('does not make the same Alert due again when spend climbs back', () => {
    const cycle = currentCycle(25, '2026-08-26');
    const categories = seedDefaultCategories(makeCounterIds('cat'));
    const categoryId = categories[0]!.id;
    const budgets = setCap([], categoryId, 10_000);
    const purchase = { amountMinor: 8_500, categoryId, day: '2026-08-26' };
    const makeId = makeCounterIds('e');
    const due = (entries: Entry[], fired: AlertRecord[]) =>
      dueAlerts(categoryBudgets(categories, budgets, entries, cycle), cycle, fired);

    const bought = addExpense([], purchase, makeId);
    const alerts = due(bought, []);
    expect(alerts.map((a) => a.threshold)).toEqual([80]);
    const fired = recordAlerts([], alerts, cycle);

    const refunded = addRefund(bought, purchase, makeId);
    expect(due(refunded, [])).toEqual([]);
    expect(due(addExpense(refunded, purchase, makeId), fired)).toEqual([]);
  });
});
