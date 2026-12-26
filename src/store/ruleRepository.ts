// Persistence adapter for the user-taught Categorization rules (T8).
//
// Thin like the other repositories: resolution and learning live in `core`. Only
// what the user taught is stored — the seeded rules ship with the app.

import type { CategorizationRule } from '../core';
import type { EncryptedStore } from './encryptedStore';

const RULES_KEY = 'entities.categorizationRules';

export class RuleRepository {
  constructor(private readonly store: EncryptedStore) {}

  /** Load the taught rules; a fresh install has been taught nothing yet. */
  load(): CategorizationRule[] {
    return this.store.read<CategorizationRule[]>(RULES_KEY) ?? [];
  }

  save(rules: readonly CategorizationRule[]): void {
    this.store.write(RULES_KEY, rules);
  }
}
