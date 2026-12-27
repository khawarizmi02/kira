// Persistence adapter for No-Spend Days (T11).
//
// Thin like the other repositories: only the days the user marked are stored. The
// Streak itself never is — `core` derives it (ADR-0002).

import type { LocalDay } from '../core';
import type { EncryptedStore } from './encryptedStore';

const NO_SPEND_DAYS_KEY = 'entities.noSpendDays';

export class NoSpendRepository {
  constructor(private readonly store: EncryptedStore) {}

  /** Load the marked days; a fresh install has none. */
  load(): LocalDay[] {
    return this.store.read<LocalDay[]>(NO_SPEND_DAYS_KEY) ?? [];
  }

  save(days: readonly LocalDay[]): void {
    this.store.write(NO_SPEND_DAYS_KEY, days);
  }
}
