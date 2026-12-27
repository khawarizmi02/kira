// React binding for recurring expenses (T12): holds what the user decided, applies
// the pure `core` operations, and persists through the encrypted store. The list is
// recomputed from those decisions and the logged entries, so the provider must sit
// inside CategoryProvider and ExpenseProvider.
//
// Nothing here logs an Expense (ADR-0003); that takes the user confirming a prompt.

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
  NO_RECURRING,
  declareRecurring,
  keepRecurring,
  recurringExpenses,
  removeRecurring,
  type DeclareRecurringInput,
  type RecurringDecisions,
  type RecurringExpense,
} from '../core';
import { useCategories } from './categoryContext';
import { useExpenses } from './expenseContext';
import { RecurringRepository } from './recurringRepository';
import { useStore } from './storeContext';

const makeId = () => Crypto.randomUUID();

interface RecurringContextValue {
  /** False until both the decisions and the entries have been read. */
  ready: boolean;
  /** Every recurring expense as of today, soonest first and expired last. */
  recurring: RecurringExpense[];
  declare: (input: DeclareRecurringInput) => void;
  /** Stop tracking one; its Expenses stay. */
  remove: (recurring: RecurringExpense) => void;
  /** Answer "still active?" with yes. */
  keep: (recurring: RecurringExpense) => void;
}

const RecurringContext = createContext<RecurringContextValue | null>(null);

export function RecurringProvider({ children }: { children: React.ReactNode }) {
  const { ready: storeReady, store } = useStore();
  const { categories } = useCategories();
  const { ready: expensesReady, entries, today } = useExpenses();
  const [decisions, setDecisions] = useState<RecurringDecisions>(NO_RECURRING);
  const [loaded, setLoaded] = useState(false);
  const repoRef = useRef<RecurringRepository | null>(null);

  useEffect(() => {
    if (!storeReady) {
      return;
    }
    // Without a store, decisions simply go unpersisted.
    if (store) {
      const repo = new RecurringRepository(store);
      repoRef.current = repo;
      setDecisions(repo.load());
    }
    setLoaded(true);
  }, [storeReady, store]);

  const value = useMemo<RecurringContextValue>(() => {
    const commit = (next: RecurringDecisions) => {
      setDecisions(next);
      repoRef.current?.save(next);
    };

    return {
      ready: loaded && expensesReady,
      recurring: recurringExpenses(entries, decisions, categories, today),
      declare: (input) => commit(declareRecurring(decisions, input, makeId)),
      remove: (recurring) => commit(removeRecurring(decisions, recurring)),
      keep: (recurring) => commit(keepRecurring(decisions, recurring, today)),
    };
  }, [loaded, expensesReady, entries, decisions, categories, today]);

  return <RecurringContext.Provider value={value}>{children}</RecurringContext.Provider>;
}

export function useRecurring(): RecurringContextValue {
  const ctx = useContext(RecurringContext);
  if (!ctx) {
    throw new Error('useRecurring must be used within a RecurringProvider');
  }
  return ctx;
}
