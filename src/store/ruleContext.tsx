// React binding for Categorization rules (T8): holds the user-taught rules,
// applies the pure `core` operations, and persists through the encrypted store.
// Rules resolve to categories, so the provider must sit inside CategoryProvider.

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { guessCategory, learnCategory, type CategorizationRule } from '../core';
import { useCategories } from './categoryContext';
import { RuleRepository } from './ruleRepository';
import { useStore } from './storeContext';

interface RuleContextValue {
  /** The category id guessed for a merchant, or undefined without a guess. */
  guess: (merchant: string) => string | undefined;
  /** Learn from the category an Expense from this merchant was saved under. */
  learn: (merchant: string, categoryId: string) => void;
}

const RuleContext = createContext<RuleContextValue | null>(null);

export function RuleProvider({ children }: { children: React.ReactNode }) {
  const { ready: storeReady, store } = useStore();
  const { categories } = useCategories();
  const [rules, setRules] = useState<readonly CategorizationRule[]>([]);
  const repoRef = useRef<RuleRepository | null>(null);

  useEffect(() => {
    // Without a store only the seeded rules apply, and lessons go unpersisted.
    if (!storeReady || !store) {
      return;
    }
    const repo = new RuleRepository(store);
    repoRef.current = repo;
    setRules(repo.load());
  }, [storeReady, store]);

  const value = useMemo<RuleContextValue>(() => {
    const commit = (next: readonly CategorizationRule[]) => {
      // Most saves accept the guess and teach nothing, so there's nothing to write.
      if (next === rules) {
        return;
      }
      setRules(next);
      repoRef.current?.save(next);
    };

    return {
      guess: (merchant) => guessCategory(rules, categories, merchant),
      learn: (merchant, categoryId) =>
        commit(learnCategory(rules, categories, merchant, categoryId)),
    };
  }, [rules, categories]);

  return <RuleContext.Provider value={value}>{children}</RuleContext.Provider>;
}

export function useRules(): RuleContextValue {
  const ctx = useContext(RuleContext);
  if (!ctx) {
    throw new Error('useRules must be used within a RuleProvider');
  }
  return ctx;
}
