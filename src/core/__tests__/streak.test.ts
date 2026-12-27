// T11: Streak and No-Spend Day — derived from closed days, never counted (ADR-0002).
//
// Exercised through the `core` public API only.

import {
  StreakError,
  addExpense,
  addRefund,
  dayClosure,
  longestStreak,
  markNoSpend,
  streakOn,
  toLocalDay,
  type Entry,
  type LocalDay,
} from '..';
import { makeCounterIds } from './helpers';

const makeId = makeCounterIds('e');

/** One small Expense on each of `days`, logged in the order given. */
function expensesOn(...days: LocalDay[]): Entry[] {
  return days.reduce<Entry[]>(
    (entries, day) =>
      addExpense(entries, { amountMinor: 1_000, categoryId: 'cat-dining', day }, makeId),
    [],
  );
}

describe('a streak of days closed by Expenses', () => {
  it('is zero before anything is logged', () => {
    expect(streakOn([], [], '2026-08-10')).toEqual({ days: 0, todayClosure: undefined });
  });

  it('counts consecutive days up to and including today', () => {
    const entries = expensesOn('2026-08-08', '2026-08-09', '2026-08-10');
    expect(streakOn(entries, [], '2026-08-10')).toEqual({ days: 3, todayClosure: 'expense' });
  });

  it('counts a day once however much was logged on it', () => {
    const entries = expensesOn('2026-08-10', '2026-08-10', '2026-08-09');
    expect(streakOn(entries, [], '2026-08-10').days).toBe(2);
  });

  it('survives a today that is still open, without counting it', () => {
    const entries = expensesOn('2026-08-08', '2026-08-09');
    expect(streakOn(entries, [], '2026-08-10')).toEqual({ days: 2, todayClosure: undefined });
  });

  it('resets once a whole day has gone by unclosed, with no grace day', () => {
    const entries = expensesOn('2026-08-07', '2026-08-08');
    expect(streakOn(entries, [], '2026-08-10').days).toBe(0);
  });

  it('starts again at one after a missed day', () => {
    const entries = expensesOn('2026-08-07', '2026-08-08', '2026-08-10');
    expect(streakOn(entries, [], '2026-08-10').days).toBe(1);
  });

  it('is stitched back together by back-dating an Expense into the gap', () => {
    // The 9th is logged last, after the streak had already broken.
    const entries = expensesOn('2026-08-07', '2026-08-08', '2026-08-10', '2026-08-09');
    expect(streakOn(entries, [], '2026-08-10').days).toBe(4);
  });

  it('runs across month and leap-day boundaries', () => {
    const entries = expensesOn('2028-02-28', '2028-02-29', '2028-03-01');
    expect(streakOn(entries, [], '2028-03-01').days).toBe(3);
  });

  it('does not count a Refund as closing the day', () => {
    const entries = addRefund(
      expensesOn('2026-08-09'),
      { amountMinor: 1_000, categoryId: 'cat-dining', day: '2026-08-10' },
      makeId,
    );
    expect(streakOn(entries, [], '2026-08-10')).toEqual({ days: 1, todayClosure: undefined });
  });

  it('turns the day over at device-local midnight', () => {
    const entries = expensesOn(toLocalDay(new Date(2026, 7, 10, 23, 59, 59)));
    expect(streakOn(entries, [], toLocalDay(new Date(2026, 7, 10, 0, 0, 0))).todayClosure).toBe('expense');
    expect(streakOn(entries, [], toLocalDay(new Date(2026, 7, 11, 0, 0, 0)))).toEqual({
      days: 1,
      todayClosure: undefined,
    });
    expect(streakOn(entries, [], toLocalDay(new Date(2026, 7, 12, 0, 0, 0))).days).toBe(0);
  });
});

describe('No-Spend Days', () => {
  it('closes today just as an Expense does', () => {
    const entries = expensesOn('2026-08-08', '2026-08-09');
    const noSpendDays = markNoSpend(entries, [], '2026-08-10');
    expect(streakOn(entries, noSpendDays, '2026-08-10')).toEqual({ days: 3, todayClosure: 'no-spend' });
  });

  it('repairs a broken streak when a past day is marked', () => {
    const entries = expensesOn('2026-08-07', '2026-08-08', '2026-08-10');
    expect(streakOn(entries, [], '2026-08-10').days).toBe(1);

    const noSpendDays = markNoSpend(entries, [], '2026-08-09');
    expect(streakOn(entries, noSpendDays, '2026-08-10').days).toBe(4);
  });

  it('leaves the streak broken while any day in the gap is still open', () => {
    const entries = expensesOn('2026-08-06', '2026-08-09', '2026-08-10');
    const noSpendDays = markNoSpend(entries, [], '2026-08-08');
    expect(streakOn(entries, noSpendDays, '2026-08-10').days).toBe(3);
  });

  it('can be a whole streak on their own', () => {
    const noSpendDays = markNoSpend([], markNoSpend([], [], '2026-08-09'), '2026-08-10');
    expect(streakOn([], noSpendDays, '2026-08-10').days).toBe(2);
  });

  it('changes nothing when the day is already marked', () => {
    const once = markNoSpend([], [], '2026-08-10');
    expect(markNoSpend([], once, '2026-08-10')).toEqual(['2026-08-10']);
  });

  it('refuses a day that has an Expense on it', () => {
    expect(() => markNoSpend(expensesOn('2026-08-10'), [], '2026-08-10')).toThrow(StreakError);
  });

  it('accepts a day that only has a Refund on it', () => {
    const entries = addRefund(
      [],
      { amountMinor: 1_000, categoryId: 'cat-dining', day: '2026-08-10' },
      makeId,
    );
    expect(markNoSpend(entries, [], '2026-08-10')).toEqual(['2026-08-10']);
  });

  it('rejects a day that is not a real calendar date', () => {
    expect(() => markNoSpend([], [], '2026-02-30')).toThrow(StreakError);
  });

  it('gives way to an Expense logged on the same day afterwards', () => {
    const noSpendDays = markNoSpend([], [], '2026-08-10');
    const entries = expensesOn('2026-08-10');
    expect(dayClosure(entries, noSpendDays, '2026-08-10')).toBe('expense');
    expect(streakOn(entries, noSpendDays, '2026-08-10')).toEqual({ days: 1, todayClosure: 'expense' });
  });

  it('reads an open day as closed by nothing', () => {
    expect(dayClosure([], [], '2026-08-10')).toBeUndefined();
  });
});

describe('the longest streak', () => {
  it('is zero before anything is logged', () => {
    expect(longestStreak([], [])).toBe(0);
  });

  it('remembers the best run after it was broken', () => {
    const entries = expensesOn('2026-08-01', '2026-08-02', '2026-08-03', '2026-08-06');
    expect(longestStreak(entries, [])).toBe(3);
  });

  it('counts No-Spend Days, and grows when a gap is filled', () => {
    const entries = expensesOn('2026-08-01', '2026-08-02', '2026-08-04');
    expect(longestStreak(entries, [])).toBe(2);
    expect(longestStreak(entries, ['2026-08-03'])).toBe(4);
  });

  it('does not count a day closed only by a Refund', () => {
    const entries = addRefund(
      expensesOn('2026-08-01'),
      { amountMinor: 500, categoryId: 'cat-dining', day: '2026-08-02' },
      makeId,
    );
    expect(longestStreak(entries, [])).toBe(1);
  });
});
