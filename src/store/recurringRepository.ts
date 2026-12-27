// Persistence adapter for recurring expenses (T12).
//
// Thin like the other repositories: only what the user decided is stored. What is
// detected, due or expired never is — `core` derives it from the logged entries.

import { NO_RECURRING, type RecurringDecisions } from '../core';
import type { EncryptedStore } from './encryptedStore';

const RECURRING_KEY = 'entities.recurring';

export class RecurringRepository {
  constructor(private readonly store: EncryptedStore) {}

  /** Load the user's decisions; a fresh install has none. */
  load(): RecurringDecisions {
    return this.store.read<RecurringDecisions>(RECURRING_KEY) ?? NO_RECURRING;
  }

  save(decisions: RecurringDecisions): void {
    this.store.write(RECURRING_KEY, decisions);
  }
}
