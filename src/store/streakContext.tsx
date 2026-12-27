// React binding for the Streak (T11): holds the marked No-Spend Days, applies the
// pure `core` operations, and persists through the encrypted store. The Streak is
// recomputed from them and the logged entries, so the provider must sit inside
// ExpenseProvider.

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  dayClosure,
  longestStreak,
  markNoSpend,
  streakOn,
  type DayClosure,
  type Entry,
  type LocalDay,
  type Streak,
} from '../core';
import { useExpenses } from './expenseContext';
import { NoSpendRepository } from './noSpendRepository';
import { useStore } from './storeContext';

interface StreakContextValue {
  /** The Streak as of today. */
  streak: Streak;
  /** The best run of closed days there has been. */
  longest: number;
  /** The days marked No-Spend. */
  noSpendDays: readonly LocalDay[];
  /**
   * The Streak once `entry` counts too — for the save that has just logged it,
   * before React has re-rendered this provider with it.
   */
  streakAfter: (entry: Entry) => Streak;
  /** What closed a day, or undefined while it is open. */
  closureOf: (day: LocalDay) => DayClosure | undefined;
  /** Mark a day No-Spend; returns the Streak that leaves. */
  markNoSpend: (day: LocalDay) => Streak;
}

const StreakContext = createContext<StreakContextValue | null>(null);

export function StreakProvider({ children }: { children: React.ReactNode }) {
  const { ready: storeReady, store } = useStore();
  const { entries, today } = useExpenses();
  const [noSpendDays, setNoSpendDays] = useState<readonly LocalDay[]>([]);
  const repoRef = useRef<NoSpendRepository | null>(null);

  useEffect(() => {
    // Without a store, marked days simply go unpersisted.
    if (!storeReady || !store) {
      return;
    }
    const repo = new NoSpendRepository(store);
    repoRef.current = repo;
    setNoSpendDays(repo.load());
  }, [storeReady, store]);

  const value = useMemo<StreakContextValue>(
    () => ({
      streak: streakOn(entries, noSpendDays, today),
      longest: longestStreak(entries, noSpendDays),
      noSpendDays,
      streakAfter: (entry) => streakOn([...entries, entry], noSpendDays, today),
      closureOf: (day) => dayClosure(entries, noSpendDays, day),
      markNoSpend: (day) => {
        const next = markNoSpend(entries, noSpendDays, day);
        setNoSpendDays(next);
        repoRef.current?.save(next);
        return streakOn(entries, next, today);
      },
    }),
    [entries, noSpendDays, today],
  );

  return <StreakContext.Provider value={value}>{children}</StreakContext.Provider>;
}

export function useStreak(): StreakContextValue {
  const ctx = useContext(StreakContext);
  if (!ctx) {
    throw new Error('useStreak must be used within a StreakProvider');
  }
  return ctx;
}
