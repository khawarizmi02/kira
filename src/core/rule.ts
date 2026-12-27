// Categorization rule logic (T8).
//
// Merchant → category guesses. See CONTEXT.md § Categorization rule. Seeded rules
// are constants here and are never stored; only what the user teaches is data, so
// a later release can ship better seeds without migrating anyone.

import { DEFAULT_CATEGORY_SEEDS, findCategory, type CategorySeedName } from './category';
import type { CategorizationRule, Category } from './types';

/**
 * The common merchants Kira ships with, grouped by the *seeded* name of the
 * category they belong to. Written as merchant keys (see `merchantKey`).
 */
const SEEDED_MERCHANTS: ReadonlyArray<{
  category: CategorySeedName;
  merchants: readonly string[];
}> = [
  {
    category: 'Groceries',
    merchants: [
      '99 speedmart',
      'aeon',
      'aldi',
      'cold storage',
      'econsave',
      'giant',
      'jaya grocer',
      'lotuss',
      'mydin',
      'nsk',
      'tesco',
      'village grocer',
    ],
  },
  {
    category: 'Dining',
    merchants: [
      'burger king',
      'chagee',
      'dominos',
      'food panda',
      'foodpanda',
      'grab food',
      'grabfood',
      'kfc',
      'mcd',
      'mcdonalds',
      'nandos',
      'oldtown white coffee',
      'pizza hut',
      'secret recipe',
      'shopee food',
      'shopeefood',
      'starbucks',
      'subway',
      'tealive',
      'uber eats',
      'zus',
    ],
  },
  {
    category: 'Transport',
    merchants: [
      'airasia',
      'caltex',
      'grab',
      'ktm',
      'lrt',
      'mrt',
      'petron',
      'petronas',
      'rapidkl',
      'shell',
      'touch n go',
      'uber',
    ],
  },
  {
    category: 'Bills',
    merchants: [
      'air selangor',
      'astro',
      'celcom',
      'digi',
      'indah water',
      'maxis',
      'telekom malaysia',
      'tenaga nasional',
      'tnb',
      'u mobile',
      'unifi',
    ],
  },
  {
    category: 'Entertainment',
    merchants: [
      'disney',
      'gsc',
      'golden screen cinemas',
      'netflix',
      'playstation',
      'spotify',
      'steam',
      'tgv',
      'youtube premium',
    ],
  },
  {
    category: 'Shopping',
    merchants: [
      'amazon',
      'daiso',
      'decathlon',
      'h m',
      'ikea',
      'lazada',
      'mr d i y',
      'mr diy',
      'shopee',
      'uniqlo',
      'zalora',
    ],
  },
];

const SEEDED_RULES = SEEDED_MERCHANTS.flatMap(({ category, merchants }) =>
  merchants.map((merchant) => ({ merchant, category })),
);

/**
 * The form merchants are compared in: case, punctuation and spacing are how a
 * name was typed, not who was paid. Apostrophes and trademark signs vanish
 * ("McDonald's" is one word); other punctuation separates words. Letters of every script are kept.
 */
export function merchantKey(merchant: string): string {
  return merchant
    // Before NFKC, which would spell ™ out as the letters "TM".
    .replace(/[®™©'’‘`\u200b]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s!-/:-@[-_{-~–—·•“”„]+/g, ' ')
    .trim();
}

/** Whether this names a merchant at all, rather than being blank or punctuation. */
export function namesMerchant(merchant: string): boolean {
  return merchantKey(merchant) !== '';
}

/** Whether `phrase` appears in `key` as whole words. */
function containsPhrase(key: string, phrase: string): boolean {
  return ` ${key} `.includes(` ${phrase} `);
}

/** Of the entries naming this merchant, the most specific: the longest phrase. */
function longestMatch<T>(
  key: string,
  entries: readonly T[],
  phraseOf: (entry: T) => string,
): T | undefined {
  return entries.reduce<T | undefined>((best, entry) => {
    const phrase = phraseOf(entry);
    const longer = best === undefined || phrase.length > phraseOf(best).length;
    return longer && containsPhrase(key, phrase) ? entry : best;
  }, undefined);
}

/**
 * The user's category that a default seed became. Found by its position
 * among the seeded categories rather than by name, because a rename must not
 * break the rule — and positions hold, since categories are archived but never
 * removed or reordered. `DEFAULT_CATEGORY_SEEDS` is therefore append-only.
 */
function seededCategory(
  categories: readonly Category[],
  name: CategorySeedName,
): Category | undefined {
  const position = DEFAULT_CATEGORY_SEEDS.findIndex((seed) => seed.name === name);
  return categories.filter((c) => c.seeded)[position];
}

/**
 * Guess the category id for a merchant, or undefined when there is no guess.
 *
 * Rules match as whole words anywhere in the name, so one covers every branch
 * ("Starbucks KLCC"). A user-taught rule overrides the seed for its merchant; only
 * a more specific seed still wins — teaching "Grab" says nothing about "Grab
 * Food".
 *
 * Archived categories are never guessed, since they are hidden from new-expense
 * entry; a taught rule pointing at one yields no guess rather than reviving the
 * seed the user already rejected.
 */
export function guessCategory(
  rules: readonly CategorizationRule[],
  categories: readonly Category[],
  merchant: string,
): string | undefined {
  const key = merchantKey(merchant);
  const taught = longestMatch(key, rules, (rule) => rule.merchantKey);
  const seeded = longestMatch(key, SEEDED_RULES, (rule) => rule.merchant);

  let category: Category | undefined;
  if (taught && taught.merchantKey.length >= (seeded?.merchant.length ?? 0)) {
    category = findCategory(categories, taught.categoryId);
  } else if (seeded) {
    category = seededCategory(categories, seeded.category);
  }
  return category && !category.archived ? category.id : undefined;
}

/**
 * Learn from the category an Expense was saved under. Returns a list in which
 * the merchant's rule points at `categoryId` — the same list if nothing changed.
 *
 * Accepting the guess teaches nothing — only a correction, or a merchant Kira had
 * no guess for, is news. An Expense without a merchant teaches nothing either.
 */
export function learnCategory(
  rules: readonly CategorizationRule[],
  categories: readonly Category[],
  merchant: string,
  categoryId: string,
): readonly CategorizationRule[] {
  const key = merchantKey(merchant);
  if (key === '' || guessCategory(rules, categories, merchant) === categoryId) {
    return rules;
  }
  return [...rules.filter((rule) => rule.merchantKey !== key), { merchantKey: key, categoryId }];
}
