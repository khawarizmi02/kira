// React binding for logged entries — Expenses and Refunds — mirroring
// CategoryProvider: holds them in state, applies the pure `core` operations, and persists
// through the encrypted store. All entry *logic* stays in `core`.

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as Crypto from 'expo-crypto';
import {
  addExpense,
  addRefund,
  entriesInCycleByCategory,
  groupByDay,
  recentEntries,
  spentInCycle,
  spentOn,
  type Cycle,
  type DayGroup,
  type Entry,
  type Expense,
  type ExpenseInput,
  type LocalDay,
  type Refund,
  type RefundInput,
} from '../core';
import { ExpenseRepository } from './expenseRepository';
import { useStore } from './storeContext';
import { useToday } from './useToday';

const makeId = () => Crypto.randomUUID();

/** How many entries Home's "recent" list shows. */
const RECENT_LIMIT = 5;

interface ExpenseContextValue {
  ready: boolean;
  /** Everything logged, Expenses and Refunds together, in capture order. */
  entries: Entry[];
  /** Log an expense; returns the one that was created. */
  log: (input: ExpenseInput) => Expense;
  /** Log a refund; returns the one that was created. */
  logRefund: (input: RefundInput) => Refund;
  /** Total spent on a day, in minor units. */
  spentOn: (day: LocalDay) => number;
  /**
   * Total spent inside a Cycle, in minor units. The Cycle is passed in rather
   * than read here so this provider stays independent of the settings that
   * anchor it.
   */
  spentInCycle: (cycle: Cycle) => number;
  /**
   * One category's entries inside a Cycle, most recently logged first — the
   * list the category detail overlay shows.
   */
  inCycleByCategory: (cycle: Cycle, categoryId: string) => Entry[];
  /** The day-grouped history, newest day first, with per-day totals. */
  byDay: DayGroup[];
  /** The most recently logged entries, newest first. */
  recent: Entry[];
  /** The device-local day as of the last render (see CONTEXT.md § Day). */
  today: LocalDay;
}

const ExpenseContext = createContext<ExpenseContextValue | null>(null);

export function ExpenseProvider({ children }: { children: React.ReactNode }) {
  const { ready: storeReady, store } = useStore();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState(false);
  const repoRef = useRef<ExpenseRepository | null>(null);

  useEffect(() => {
    if (!storeReady) {
      return;
    }
    if (store) {
      const repo = new ExpenseRepository(store);
      repoRef.current = repo;
      setEntries(repo.load());
    }
    // Without a store there is simply nothing logged yet, unpersisted.
    setReady(true);
  }, [storeReady, store]);

  const today = useToday();

  const value = useMemo<ExpenseContextValue>(() => {
    const commit = (next: Entry[]) => {
      setEntries(next);
      repoRef.current?.save(next);
    };

    return {
      ready,
      entries,
      log: (input) => {
        const next = addExpense(entries, input, makeId);
        commit(next);
        // `addExpense` appends, so the new expense is last.
        return next[next.length - 1] as Expense;
      },
      logRefund: (input) => {
        const next = addRefund(entries, input, makeId);
        commit(next);
        return next[next.length - 1] as Refund;
      },
      spentOn: (day) => spentOn(entries, day),
      spentInCycle: (cycle) => spentInCycle(entries, cycle),
      inCycleByCategory: (cycle, categoryId) =>
        entriesInCycleByCategory(entries, cycle, categoryId),
      byDay: groupByDay(entries),
      recent: recentEntries(entries, RECENT_LIMIT),
      today,
    };
  }, [entries, ready, today]);

  return <ExpenseContext.Provider value={value}>{children}</ExpenseContext.Provider>;
}

export function useExpenses(): ExpenseContextValue {
  const ctx = useContext(ExpenseContext);
  if (!ctx) {
    throw new Error('useExpenses must be used within an ExpenseProvider');
  }
  return ctx;
}
