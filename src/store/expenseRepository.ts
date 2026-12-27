// Persistence adapter for the core's logged entries: Expenses and Refunds.
//
// Thin by design, like CategoryRepository: all entry *logic* lives in `core`;
// this only serializes the core's plain data to/from the encrypted store.

import type { Entry } from '../core';
import type { EncryptedStore } from './encryptedStore';

// Named before Refunds joined the list (T10); renaming it would orphan stored data.
const EXPENSES_KEY = 'entities.expenses';

export class ExpenseRepository {
  constructor(private readonly store: EncryptedStore) {}

  /** Load logged entries; a fresh install simply has none. */
  load(): Entry[] {
    return this.store.read<Entry[]>(EXPENSES_KEY) ?? [];
  }

  save(entries: readonly Entry[]): void {
    this.store.write(EXPENSES_KEY, entries);
  }
}
