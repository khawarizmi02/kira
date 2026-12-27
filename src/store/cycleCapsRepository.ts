// Persistence adapter for the caps each Cycle had (T13), which "under every cap" is
// judged by. The Badges themselves are never stored — `core` derives them.

import type { CycleCaps } from '../core';
import type { EncryptedStore } from './encryptedStore';

const CYCLE_CAPS_KEY = 'entities.cycleCaps';

export class CycleCapsRepository {
  constructor(private readonly store: EncryptedStore) {}

  /** Load the records; a fresh install has none. */
  load(): CycleCaps[] {
    return this.store.read<CycleCaps[]>(CYCLE_CAPS_KEY) ?? [];
  }

  save(records: readonly CycleCaps[]): void {
    this.store.write(CYCLE_CAPS_KEY, records);
  }
}
