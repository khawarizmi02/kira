// React binding for Badges (T13): keeps the record of which caps each Cycle had, and
// derives the Badges from it and everything logged.
//
// It watches the caps rather than being told of changes, because setting one,
// archiving a category and moving the payday all change what a Cycle is judged by.

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { badges, recordCaps, type Badge, type CycleCaps } from '../core';
import { useBudgets } from './budgetContext';
import { useCategories } from './categoryContext';
import { CycleCapsRepository } from './cycleCapsRepository';
import { useExpenses } from './expenseContext';
import { useSettings } from './settingsContext';
import { useStore } from './storeContext';
import { useStreak } from './streakContext';

interface BadgeContextValue {
  /** The whole curated set in display order, locked ones included. */
  badges: Badge[];
}

const BadgeContext = createContext<BadgeContextValue | null>(null);

export function BadgeProvider({ children }: { children: React.ReactNode }) {
  const { ready: storeReady, store } = useStore();
  const { ready: settingsReady, cycle, today } = useSettings();
  const { ready: categoriesReady, categories } = useCategories();
  const { ready: budgetsReady, budgets } = useBudgets();
  const { entries } = useExpenses();
  const { noSpendDays } = useStreak();
  const [cycleCaps, setCycleCaps] = useState<CycleCaps[]>([]);
  // The same records, readable by the watcher without making it depend on its own output.
  const recordsRef = useRef<CycleCaps[]>([]);
  const repoRef = useRef<CycleCapsRepository | null>(null);

  // Declared before the watcher, so the stored records are in place when it first runs.
  useEffect(() => {
    if (!storeReady || !store) {
      return;
    }
    const repo = new CycleCapsRepository(store);
    repoRef.current = repo;
    recordsRef.current = repo.load();
  }, [storeReady, store]);

  useEffect(() => {
    // Recording before everything has loaded would note a Cycle as having no caps.
    if (!storeReady || !settingsReady || !categoriesReady || !budgetsReady) {
      return;
    }
    const next = recordCaps(recordsRef.current, categories, budgets, cycle, today);
    recordsRef.current = next;
    setCycleCaps(next);
    repoRef.current?.save(next);
  }, [storeReady, settingsReady, categoriesReady, budgetsReady, categories, budgets, cycle, today]);

  const value = useMemo<BadgeContextValue>(
    () => ({ badges: badges({ entries, noSpendDays, cycleCaps, today }) }),
    [entries, noSpendDays, cycleCaps, today],
  );

  return <BadgeContext.Provider value={value}>{children}</BadgeContext.Provider>;
}

export function useBadges(): BadgeContextValue {
  const ctx = useContext(BadgeContext);
  if (!ctx) {
    throw new Error('useBadges must be used within a BadgeProvider');
  }
  return ctx;
}
