// T8 acceptance: Categorization rules — seeded guesses, user-taught overrides and
// learning — tested through the public API.

import {
  archiveCategory,
  guessCategory,
  learnCategory,
  renameCategory,
  seedDefaultCategories,
  unarchiveCategory,
  type CategorizationRule,
} from '..';
import { makeCounterIds } from './helpers';

// Ids follow the canonical seed order: c1 Groceries, c2 Dining, c3 Transport,
// c4 Bills, c5 Entertainment, c6 Shopping, c7 Other.
const categories = seedDefaultCategories(makeCounterIds());
const GROCERIES = 'c1';
const DINING = 'c2';
const TRANSPORT = 'c3';
const SHOPPING = 'c6';

describe('seeded rules', () => {
  it('guesses the category of a common merchant', () => {
    expect(guessCategory([], categories, 'Starbucks')).toBe(DINING);
  });

  it.each(['  starbucks ', 'STARBUCKS', 'Starbucks KLCC', 'Starbucks, Pavilion'])(
    'recognises the merchant however it is written: %p',
    (merchant) => {
      expect(guessCategory([], categories, merchant)).toBe(DINING);
    },
  );

  it.each(["McDonald's", 'McDonald’s', 'mcdonalds'])('ignores apostrophes: %p', (merchant) => {
    expect(guessCategory([], categories, merchant)).toBe(DINING);
  });

  it('prefers the most specific seed', () => {
    expect(guessCategory([], categories, 'Grab')).toBe(TRANSPORT);
    expect(guessCategory([], categories, 'Grab Food')).toBe(DINING);
  });

  it.each(['Starbucks®', '“Starbucks”', 'Starbucks…', 'Ｓｔａｒｂｕｃｋｓ', 'Starbucks\u200b'])(
    'sees through typographic symbols: %p',
    (merchant) => {
      expect(guessCategory([], categories, merchant)).toBe(DINING);
    },
  );

  it.each([
    ['Shopee Food', DINING],
    ['Uber Eats', DINING],
    ['Food Panda', DINING],
    ['MR. D.I.Y.', SHOPPING],
  ])('knows the common spellings: %p', (merchant, expected) => {
    expect(guessCategory([], categories, merchant)).toBe(expected);
  });

  it('only matches whole words', () => {
    expect(guessCategory([], categories, 'Grabbers Hardware')).toBeUndefined();
  });

  it.each(['', '   ', '—', "Mak Cik's Stall"])('makes no guess for %p', (merchant) => {
    expect(guessCategory([], categories, merchant)).toBeUndefined();
  });

  it('follows a seeded category the user has renamed', () => {
    const renamed = renameCategory(categories, DINING, 'Eating out');
    expect(guessCategory([], renamed, 'Starbucks')).toBe(DINING);
  });

  it('never guesses an archived category', () => {
    const archived = archiveCategory(categories, DINING);
    expect(guessCategory([], archived, 'Starbucks')).toBeUndefined();
    // The remaining seeds still land on their own categories.
    expect(guessCategory([], archived, 'Grab')).toBe(TRANSPORT);
    expect(guessCategory([], archived, 'Jaya Grocer')).toBe(GROCERIES);
  });
});

describe('user-taught rules', () => {
  it('overrides the seed once the user recategorizes a merchant', () => {
    const before: CategorizationRule[] = [];
    const rules = learnCategory(before, categories, 'Starbucks', SHOPPING);
    expect(guessCategory(rules, categories, 'Starbucks')).toBe(SHOPPING);
    expect(before).toEqual([]); // input untouched (pure)
  });

  it('learns a merchant no seed knows', () => {
    const rules = learnCategory([], categories, "Mak Cik's Stall", DINING);
    expect(guessCategory(rules, categories, 'mak ciks stall')).toBe(DINING);
  });

  it('updates the rule when the user changes their mind', () => {
    let rules = learnCategory([], categories, 'Starbucks', SHOPPING);
    rules = learnCategory(rules, categories, 'STARBUCKS', GROCERIES);
    expect(rules).toHaveLength(1);
    expect(guessCategory(rules, categories, 'Starbucks')).toBe(GROCERIES);
  });

  it('can be taught back to the seeded category', () => {
    let rules = learnCategory([], categories, 'Starbucks', SHOPPING);
    rules = learnCategory(rules, categories, 'Starbucks', DINING);
    expect(guessCategory(rules, categories, 'Starbucks')).toBe(DINING);
  });

  it("covers the merchant's branches, as the seed it overrides did", () => {
    const rules = learnCategory([], categories, 'Starbucks', SHOPPING);
    expect(guessCategory(rules, categories, 'Starbucks KLCC')).toBe(SHOPPING);
    expect(guessCategory(rules, categories, 'Starbucks #123')).toBe(SHOPPING);
  });

  it('lets one branch be taught differently from the rest', () => {
    let rules = learnCategory([], categories, 'Starbucks KLCC', GROCERIES);
    rules = learnCategory(rules, categories, 'Starbucks', SHOPPING);
    expect(guessCategory(rules, categories, 'Starbucks KLCC')).toBe(GROCERIES);
    expect(guessCategory(rules, categories, 'Starbucks Pavilion')).toBe(SHOPPING);
  });

  it('leaves other merchants alone', () => {
    const rules = learnCategory([], categories, 'Grab', SHOPPING);
    expect(guessCategory(rules, categories, 'Grab Food')).toBe(DINING);
    expect(guessCategory(rules, categories, 'Starbucks')).toBe(DINING);
  });

  it('teaches nothing when the guess was accepted', () => {
    expect(learnCategory([], categories, 'Starbucks', DINING)).toEqual([]);
  });

  it.each(['', '  ', '—'])('teaches nothing without a merchant: %p', (merchant) => {
    expect(learnCategory([], categories, merchant, DINING)).toEqual([]);
  });

  it('makes no guess while the taught category is archived, rather than reviving the seed', () => {
    const rules = learnCategory([], categories, 'Starbucks', SHOPPING);
    const archived = archiveCategory(categories, SHOPPING);
    expect(guessCategory(rules, archived, 'Starbucks')).toBeUndefined();
    expect(guessCategory(rules, unarchiveCategory(archived, SHOPPING), 'Starbucks')).toBe(SHOPPING);
  });
});
