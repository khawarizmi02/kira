// T12: Recurring expenses — predictions, never ledger entries (ADR-0003).
//
// Exercised through the `core` public API only.

import {
  NO_RECURRING,
  RecurringError,
  addExpense,
  addRefund,
  archiveCategory,
  confirmRecurring,
  declareRecurring,
  keepRecurring,
  recurringExpenses,
  removeRecurring,
  seedDefaultCategories,
  streakOn,
  type DeclareRecurringInput,
  type Entry,
  type ExpenseInput,
  type LocalDay,
  type RecurringDecisions,
} from '..';
import { makeCounterIds } from './helpers';

const categories = seedDefaultCategories(makeCounterIds());
const BILLS = 'c4';
const ENTERTAINMENT = 'c5';

const makeId = makeCounterIds('e');

function log(entries: readonly Entry[], input: Partial<ExpenseInput>): Entry[] {
  return addExpense(
    entries,
    {
      amountMinor: 5_500,
      categoryId: ENTERTAINMENT,
      merchant: 'Netflix',
      day: '2026-01-05',
      ...input,
    },
    makeId,
  );
}

/** The same charge logged on each of `days`. */
function charges(days: readonly LocalDay[], input: Partial<ExpenseInput> = {}): Entry[] {
  return days.reduce<Entry[]>((entries, day) => log(entries, { ...input, day }), []);
}

function declare(
  input: Partial<DeclareRecurringInput> = {},
  decisions: RecurringDecisions = NO_RECURRING,
): RecurringDecisions {
  return declareRecurring(
    decisions,
    {
      merchant: 'Netflix',
      amountMinor: 5_500,
      categoryId: ENTERTAINMENT,
      cadence: 'monthly',
      firstDay: '2026-01-05',
      ...input,
    },
    makeCounterIds('r'),
  );
}

describe('a declared recurring expense', () => {
  it('is upcoming until its first day, then due', () => {
    const decisions = declare();

    expect(recurringExpenses([], decisions, categories, '2026-01-04')).toEqual([
      {
        id: 'r1',
        origin: 'declared',
        merchant: 'Netflix',
        amountMinor: 5_500,
        categoryId: ENTERTAINMENT,
        cadence: 'monthly',
        status: 'upcoming',
        day: '2026-01-05',
        promptDays: ['2026-01-05', '2026-02-05', '2026-03-05'],
      },
    ]);
    expect(recurringExpenses([], decisions, categories, '2026-01-05')).toMatchObject([
      { status: 'due', day: '2026-01-05' },
    ]);
  });

  it.each([
    ['weekly', '2026-01-05', '2026-01-12'],
    ['monthly', '2026-01-05', '2026-02-05'],
    ['yearly', '2026-01-05', '2027-01-05'],
    // Leap day falls back in ordinary years.
    ['yearly', '2028-02-29', '2029-02-28'],
  ] as const)('moves on one %s period once logged', (cadence, firstDay, next) => {
    const decisions = declare({ cadence, firstDay });
    const entries = charges([firstDay]);
    expect(recurringExpenses(entries, decisions, categories, firstDay)).toMatchObject([
      { status: 'upcoming', day: next },
    ]);
  });

  it('clamps to short months without drifting off its day', () => {
    const decisions = declare({ firstDay: '2026-01-31' });
    const january = charges(['2026-01-31']);
    const february = charges(['2026-01-31', '2026-02-28']);
    expect(recurringExpenses(january, decisions, categories, '2026-02-01')).toMatchObject([
      { day: '2026-02-28' },
    ]);
    expect(recurringExpenses(february, decisions, categories, '2026-03-01')).toMatchObject([
      { day: '2026-03-31' },
    ]);
  });

  it('counts a charge logged a little early', () => {
    const entries = charges(['2026-01-05', '2026-02-03']);
    expect(recurringExpenses(entries, declare(), categories, '2026-02-05')).toMatchObject([
      { status: 'upcoming', day: '2026-03-05' },
    ]);
  });

  it('does not let a late charge swallow the next one', () => {
    const entries = charges(['2026-01-20']);
    expect(recurringExpenses(entries, declare(), categories, '2026-01-20')).toMatchObject([
      { status: 'upcoming', day: '2026-02-05' },
    ]);
  });

  it('persists however long it goes unconfirmed, asking only about the latest', () => {
    expect(recurringExpenses([], declare(), categories, '2027-06-20')).toMatchObject([
      { status: 'due', day: '2027-06-05' },
    ]);
  });

  it('is never due before its first day, however old the charges on file', () => {
    const entries = charges(['2025-09-05']);
    expect(recurringExpenses(entries, declare(), categories, '2025-12-20')).toMatchObject([
      { status: 'upcoming', day: '2026-01-05' },
    ]);
  });

  it('is not settled by a different amount, merchant, or a Refund', () => {
    let entries = log([], { amountMinor: 1_500 });
    entries = log(entries, { merchant: 'Spotify' });
    entries = addRefund(
      entries,
      { amountMinor: 5_500, categoryId: ENTERTAINMENT, day: '2026-01-05' },
      makeId,
    );
    expect(recurringExpenses(entries, declare(), categories, '2026-01-06')).toMatchObject([
      { status: 'due', day: '2026-01-05' },
    ]);
  });

  it('recognises the merchant however it was typed', () => {
    const entries = charges(['2026-01-05'], { merchant: ' NETFLIX ' });
    expect(recurringExpenses(entries, declare(), categories, '2026-01-06')).toMatchObject([
      { status: 'upcoming' },
    ]);
  });

  it('replaces an identical declaration, and nothing else', () => {
    const once = declare();
    const twice = declare({ merchant: 'netflix', firstDay: '2026-01-09' }, once);
    expect(recurringExpenses([], twice, categories, '2026-01-01')).toMatchObject([
      { day: '2026-01-09' },
    ]);
    const other = declare({ cadence: 'yearly', amountMinor: 5_200 }, once);
    expect(recurringExpenses([], other, categories, '2026-01-01')).toHaveLength(2);
  });

  it('takes the declared amount and category over charges from before it', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
    const decisions = declare({ amountMinor: 5_900, categoryId: BILLS, firstDay: '2026-04-05' });
    expect(recurringExpenses(entries, decisions, categories, '2026-03-06')).toMatchObject([
      { amountMinor: 5_900, categoryId: BILLS },
    ]);
  });

  it('still recognises its usual amount after a one-off one', () => {
    const [due] = recurringExpenses([], declare(), categories, '2026-01-05');
    let entries: Entry[] = addExpense(
      [],
      { ...confirmRecurring(due!), amountMinor: 9_900 },
      makeId,
    );
    for (const day of ['2026-02-05', '2026-03-05', '2026-04-05']) {
      entries = log(entries, { day });
    }
    expect(recurringExpenses(entries, declare(), categories, '2026-04-06')).toMatchObject([
      { amountMinor: 5_500, status: 'upcoming', day: '2026-05-05' },
    ]);
  });

  it('keeps prompting each period while one is ignored', () => {
    expect(recurringExpenses([], declare(), categories, '2026-01-10')).toMatchObject([
      { status: 'due', promptDays: ['2026-02-05', '2026-03-05', '2026-04-05'] },
    ]);
  });

  it('keeps two charges from one merchant apart', () => {
    const music = declare({ merchant: 'Apple', amountMinor: 1_700 });
    const both = declareRecurring(
      music,
      {
        merchant: 'Apple',
        amountMinor: 390,
        categoryId: BILLS,
        cadence: 'monthly',
        firstDay: '2026-01-05',
      },
      makeCounterIds('s'),
    );
    const entries = charges(['2026-01-05'], { merchant: 'Apple', amountMinor: 390 });
    expect(recurringExpenses(entries, both, categories, '2026-01-05')).toMatchObject([
      { amountMinor: 1_700, status: 'due' },
      { amountMinor: 390, status: 'upcoming' },
    ]);
  });

  it.each([
    { merchant: '  ' },
    { merchant: '—' },
    { amountMinor: 0 },
    { amountMinor: 12.5 },
    { categoryId: ' ' },
    { firstDay: '2026-02-30' },
  ])('rejects %p', (input) => {
    expect(() => declare(input)).toThrow(RecurringError);
  });
});

describe('confirming a prompt', () => {
  const [due] = recurringExpenses([], declare(), categories, '2026-01-07');

  it('makes an ordinary Expense, dated when it was due', () => {
    const entries = addExpense([], confirmRecurring(due!), makeId);
    expect(entries).toMatchObject([
      {
        merchant: 'Netflix',
        amountMinor: 5_500,
        categoryId: ENTERTAINMENT,
        day: '2026-01-05',
        source: 'recurring-confirmed',
      },
    ]);
    expect(recurringExpenses(entries, declare(), categories, '2026-01-07')).toMatchObject([
      { status: 'upcoming', day: '2026-02-05' },
    ]);
  });

  it('settles the prompt at any amount, and expects that amount next', () => {
    const entries = addExpense([], { ...confirmRecurring(due!), amountMinor: 9_900 }, makeId);
    expect(recurringExpenses(entries, declare(), categories, '2026-01-07')).toMatchObject([
      { status: 'upcoming', amountMinor: 9_900 },
    ]);
  });

  it('settles the prompt it answers, not the merchant’s nearest in amount', () => {
    const music = declare({ merchant: 'Apple', amountMinor: 1_700 });
    const both = declareRecurring(
      music,
      {
        merchant: 'Apple',
        amountMinor: 390,
        categoryId: BILLS,
        cadence: 'monthly',
        firstDay: '2026-01-05',
      },
      makeCounterIds('s'),
    );
    const prompt = recurringExpenses([], both, categories, '2026-01-05').find(
      (r) => r.amountMinor === 1_700,
    );
    const entries = addExpense([], { ...confirmRecurring(prompt!), amountMinor: 600 }, makeId);
    expect(recurringExpenses(entries, both, categories, '2026-01-05')).toMatchObject([
      { amountMinor: 390, status: 'due' },
      { amountMinor: 600, status: 'upcoming' },
    ]);
  });

  it('settles the prompt whatever date is entered', () => {
    const entries = addExpense([], { ...confirmRecurring(due!), day: '2025-12-20' }, makeId);
    expect(recurringExpenses(entries, declare(), categories, '2026-01-07')).toMatchObject([
      { status: 'upcoming', day: '2026-02-05' },
    ]);
  });

  it('offers no category once it is archived, so the user has to pick one', () => {
    const archived = archiveCategory(categories, ENTERTAINMENT);
    const [prompt] = recurringExpenses([], declare(), archived, '2026-01-05');
    expect(prompt!.categoryId).toBeUndefined();
    expect(() => confirmRecurring(prompt!)).toThrow(RecurringError);
  });

  it('follows the category the last charge was filed under', () => {
    const entries = charges(['2026-01-05'], { categoryId: BILLS });
    expect(recurringExpenses(entries, declare(), categories, '2026-01-06')).toMatchObject([
      { categoryId: BILLS },
    ]);
  });

  it('closes its day for the Streak; ignoring the prompt does not', () => {
    expect(streakOn([], [], '2026-01-05').days).toBe(0);
    const entries = addExpense([], confirmRecurring(due!), makeId);
    expect(streakOn(entries, [], '2026-01-05').days).toBe(1);
  });
});

/** What is detected in `entries` as of `today`, with nothing declared. */
function detect(entries: readonly Entry[], today: LocalDay) {
  return recurringExpenses(entries, NO_RECURRING, categories, today);
}

describe('detection', () => {
  it('spots three regular charges and predicts the next', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
    expect(detect(entries, '2026-03-06')).toMatchObject([
      {
        origin: 'detected',
        merchant: 'Netflix',
        amountMinor: 5_500,
        categoryId: ENTERTAINMENT,
        cadence: 'monthly',
        status: 'upcoming',
        day: '2026-04-05',
      },
    ]);
    expect(detect(entries, '2026-04-05')).toMatchObject([{ status: 'due', day: '2026-04-05' }]);
  });

  it.each([
    ['weekly', ['2026-03-02', '2026-03-09', '2026-03-16'], '2026-03-23'],
    ['yearly', ['2024-03-02', '2025-03-02', '2026-03-02'], '2027-03-02'],
  ] as const)('recognises a %s cadence', (cadence, days, next) => {
    expect(detect(charges(days), days[2])).toMatchObject([{ cadence, day: next }]);
  });

  it('needs more than two charges', () => {
    expect(detect(charges(['2026-01-05', '2026-02-05']), '2026-02-06')).toEqual([]);
  });

  it('allows a few days and a small price change either way', () => {
    let entries = charges(['2026-01-05', '2026-02-07']);
    entries = log(entries, { day: '2026-03-04', amountMinor: 5_900 });
    expect(detect(entries, '2026-03-06')).toMatchObject([
      { cadence: 'monthly', amountMinor: 5_900 },
    ]);
  });

  it('finds the pattern whatever order the charges were logged in', () => {
    const entries = charges(['2026-03-05', '2026-01-05', '2026-02-05']);
    expect(detect(entries, '2026-03-06')).toMatchObject([{ day: '2026-04-05' }]);
  });

  it('keeps to the usual day of the month when one charge lands off it', () => {
    const late = charges(['2026-01-05', '2026-02-05', '2026-03-08']);
    expect(detect(late, '2026-03-08')).toMatchObject([{ day: '2026-04-05' }]);
    const short = charges(['2025-12-31', '2026-01-31', '2026-02-28']);
    expect(detect(short, '2026-02-28')).toMatchObject([{ day: '2026-03-31' }]);
  });

  it.each([
    ['irregular visits', ['2026-01-05', '2026-01-09', '2026-01-26', '2026-03-05']],
    ['daily visits', ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08']],
    // Three weekly visits, then no pattern at all.
    [
      'a pattern that broke',
      ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-21', '2026-01-22'],
    ],
  ])('ignores %s', (_name, days) => {
    expect(detect(charges(days), days[days.length - 1]!)).toEqual([]);
  });

  it('ignores different amounts, and Expenses with no merchant', () => {
    let entries = log([], { day: '2026-01-05', amountMinor: 1_000 });
    entries = log(entries, { day: '2026-02-05', amountMinor: 5_000 });
    entries = log(entries, { day: '2026-03-05', amountMinor: 20_000 });
    expect(detect(entries, '2026-03-06')).toEqual([]);
    const nameless = charges(['2026-01-05', '2026-02-05', '2026-03-05'], { merchant: '' });
    expect(detect(nameless, '2026-03-06')).toEqual([]);
  });

  it('sees past a duplicate logged on the same day', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-02-05', '2026-03-05']);
    expect(detect(entries, '2026-03-06')).toHaveLength(1);
  });

  it('survives a skipped period', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05', '2026-05-05']);
    expect(detect(entries, '2026-05-06')).toMatchObject([{ day: '2026-06-05' }]);
  });

  it.each([
    ['a late charge', '2026-04-10', '2026-05-05'],
    ['an extra purchase', '2026-03-15', '2026-04-05'],
  ])('survives %s', (_name, day, next) => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05', day]);
    expect(detect(entries, day)).toMatchObject([{ status: 'upcoming', day: next }]);
    const resumed = log(entries, { day: '2026-05-05' });
    expect(detect(resumed, '2026-05-05')).toMatchObject([{ day: '2026-06-05' }]);
  });

  it('finds a pattern again after its date moves', () => {
    const entries = charges([
      '2026-01-05',
      '2026-02-05',
      '2026-03-05',
      '2026-04-20',
      '2026-05-20',
      '2026-06-20',
    ]);
    expect(detect(entries, '2026-06-20')).toMatchObject([{ day: '2026-07-20' }]);
  });

  it('does not detect again what is already declared', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
    const all = recurringExpenses(entries, declare(), categories, '2026-03-06');
    expect(all).toMatchObject([{ origin: 'declared', day: '2026-04-05' }]);
  });

  it('is settled by a confirmation at any amount', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
    const [due] = detect(entries, '2026-04-06');
    const confirmed = addExpense(
      entries,
      { ...confirmRecurring(due!), amountMinor: 9_900 },
      makeId,
    );
    expect(detect(confirmed, '2026-04-06')).toMatchObject([
      { status: 'upcoming', day: '2026-05-05', amountMinor: 9_900 },
    ]);
  });
});

describe('expiry', () => {
  const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
  const statusOn = (today: LocalDay, decisions = NO_RECURRING) =>
    recurringExpenses(entries, decisions, categories, today)[0]?.status;

  it('stops prompting for a detected one after two unconfirmed periods', () => {
    expect(statusOn('2026-04-05')).toBe('due');
    // April went unconfirmed; May is asked about.
    expect(statusOn('2026-05-05')).toBe('due');
    expect(statusOn('2026-06-04')).toBe('due');
    // April and May both went unconfirmed.
    expect(statusOn('2026-06-05')).toBe('expired');
  });

  it('plans no prompt beyond expiry', () => {
    expect(detect(entries, '2026-04-05')).toMatchObject([{ promptDays: ['2026-05-05'] }]);
    expect(detect(entries, '2026-06-10')).toMatchObject([{ promptDays: [] }]);
  });

  it('lists expired ones last', () => {
    const spotify = declare({ merchant: 'Spotify', firstDay: '2026-07-01' });
    expect(
      recurringExpenses(entries, spotify, categories, '2026-06-10').map((r) => r.status),
    ).toEqual(['upcoming', 'expired']);
  });

  it('comes back when the user says it is still active, for another two periods', () => {
    const [expired] = recurringExpenses(entries, NO_RECURRING, categories, '2026-06-10');
    const kept = keepRecurring(NO_RECURRING, expired!, '2026-06-10');
    expect(recurringExpenses(entries, kept, categories, '2026-06-10')).toMatchObject([
      { status: 'due', day: '2026-06-05' },
    ]);
    expect(statusOn('2026-07-05', kept)).toBe('due');
    expect(statusOn('2026-08-05', kept)).toBe('expired');

    const [again] = recurringExpenses(entries, kept, categories, '2026-08-10');
    expect(statusOn('2026-08-10', keepRecurring(kept, again!, '2026-08-10'))).toBe('due');
  });

  it('comes back when the charge is logged again', () => {
    const resumed = log(entries, { day: '2026-08-05' });
    expect(detect(resumed, '2026-08-06')).toMatchObject([
      { status: 'upcoming', day: '2026-09-05' },
    ]);
  });
});

describe('removal', () => {
  it('forgets a declared one without touching its Expenses', () => {
    const entries = charges(['2026-01-05']);
    const [declared] = recurringExpenses(entries, declare(), categories, '2026-01-06');
    const removed = removeRecurring(declare(), declared!);
    expect(recurringExpenses(entries, removed, categories, '2026-02-05')).toEqual([]);
    expect(entries).toHaveLength(1);
  });

  it('is not undone by detecting the same charges, then or later', () => {
    const entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
    const declared = declare();
    const [fromUser] = recurringExpenses(entries, declared, categories, '2026-03-06');
    const [fromKira] = detect(entries, '2026-03-06');
    const later = log(entries, { day: '2026-04-05' });

    for (const removed of [
      removeRecurring(declared, fromUser!),
      removeRecurring(NO_RECURRING, fromKira!),
    ]) {
      expect(recurringExpenses(entries, removed, categories, '2026-03-06')).toEqual([]);
      expect(recurringExpenses(later, removed, categories, '2026-04-06')).toEqual([]);
    }
  });

  it('leaves the merchant’s other charges, and lets the user declare it again', () => {
    let entries = charges(['2026-01-05', '2026-02-05', '2026-03-05']);
    for (const day of ['2026-01-20', '2026-02-20', '2026-03-20']) {
      entries = log(entries, { day, amountMinor: 1_700 });
    }
    const [soonest] = detect(entries, '2026-03-21');
    const removed = removeRecurring(NO_RECURRING, soonest!);
    expect(recurringExpenses(entries, removed, categories, '2026-03-21')).toMatchObject([
      { amountMinor: 1_700 },
    ]);
    expect(
      recurringExpenses(entries, declare({}, removed), categories, '2026-03-21'),
    ).toHaveLength(2);
  });
});
