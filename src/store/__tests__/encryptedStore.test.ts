import { EncryptedStore } from '../encryptedStore';

// Fakes for the native modules. `mockDevice` is what survives a restart; `fuse`
// counts down native calls and then fails every one, as if the app were killed.
const mockDevice = {
  keystore: new Map<string, string>(),
  files: new Map<string, { key: string; data: Map<string, unknown> }>(),
  fuse: Infinity,
  failOn: null as string | null,
  /** False in Expo Go, which doesn't bundle the native side of MMKV. */
  hasNitro: true,
  fatalErrors: 0,
  step(name: string, arg = '') {
    if (this.fuse <= 0 || this.failOn === name || this.failOn === `${name} ${arg}`) {
      throw new Error(`native failure: ${name}`);
    }
    this.fuse -= 1;
  },
};

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (id: string) => {
    mockDevice.step('keystore.get', id);
    return mockDevice.keystore.get(id) ?? null;
  },
  setItemAsync: async (id: string, value: string) => {
    mockDevice.step('keystore.set');
    mockDevice.keystore.set(id, value);
  },
  deleteItemAsync: async (id: string) => {
    mockDevice.step('keystore.delete');
    mockDevice.keystore.delete(id);
  },
}));

jest.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(require('crypto').randomBytes(n)),
}));

jest.mock('react-native', () => ({
  TurboModuleRegistry: {
    get: (name: string) => (name === 'NitroModules' && mockDevice.hasNitro ? {} : null),
  },
}));

jest.mock('react-native-mmkv', () => {
  // Like MMKV 4: merely loading it without its native side throws. Metro reports
  // that as a fatal error even inside a try/catch, so the app must not load it.
  if (!mockDevice.hasNitro) {
    mockDevice.fatalErrors += 1;
    throw new Error('Failed to get NitroModules');
  }
  class MockMMKV {
    private readonly id: string;
    private readonly key: string;
    constructor({ id, encryptionKey }: { id: string; encryptionKey: string }) {
      mockDevice.step('mmkv.open');
      this.id = id;
      const bytes = Buffer.from(encryptionKey, 'utf8');
      if (bytes.length > 16) {
        throw new Error('`encryptionKey` cannot be longer than 16 bytes'); // MMKV 4's documented limit.
      }
      this.key = bytes.toString('hex');
      if (!mockDevice.files.has(id)) {
        mockDevice.files.set(id, { key: this.key, data: new Map() });
      }
    }
    private data(call: string) {
      mockDevice.step(call);
      const file = mockDevice.files.get(this.id)!;
      // Like MMKV: the wrong key reads as empty, not as an error.
      return file.key === this.key ? file.data : new Map<string, unknown>();
    }
    getString(k: string) {
      const v = this.data('mmkv.getString').get(k);
      return typeof v === 'string' ? v : undefined;
    }
    contains(k: string) {
      return this.data('mmkv.contains').has(k);
    }
    getAllKeys() {
      return [...this.data('mmkv.getAllKeys').keys()];
    }
    set(k: string, v: unknown) {
      this.data('mmkv.set').set(k, v);
    }
    remove(k: string) {
      return this.data('mmkv.remove').delete(k);
    }
    clearAll() {
      this.data('mmkv.clearAll').clear();
    }
  }
  return {
    createMMKV: (config: { id: string; encryptionKey: string }) => new MockMMKV(config),
  };
});

const LEGACY_KEY_ID = 'kira.store.encryptionKey';
const LEGACY_KEY = '0123456789abcdef'.repeat(4);
const ENTRIES = { expenses: [{ id: 'a', amount: 1250 }], settings: { payday: 25 }, rules: [] };

function installLegacy() {
  mockDevice.keystore.set(LEGACY_KEY_ID, LEGACY_KEY);
  mockDevice.files.set('kira.default', {
    key: Buffer.from(LEGACY_KEY.slice(0, 16)).toString('hex'),
    data: new Map(Object.entries(ENTRIES).map(([k, v]) => [k, JSON.stringify(v)])),
  });
}

function expectAllEntries(store: EncryptedStore) {
  for (const [key, value] of Object.entries(ENTRIES)) {
    expect(store.read(key)).toEqual(value);
  }
}

beforeEach(() => {
  mockDevice.keystore.clear();
  mockDevice.files.clear();
  mockDevice.fuse = Infinity;
  mockDevice.failOn = null;
  mockDevice.hasNitro = true;
  mockDevice.fatalErrors = 0;
});

describe('hosts without the native store, such as Expo Go', () => {
  it('fail to open in a way the app can catch, leaving no key behind', async () => {
    mockDevice.hasNitro = false;
    jest.resetModules();
    const { EncryptedStore: Unavailable } =
      require('../encryptedStore') as typeof import('../encryptedStore');
    await expect(Unavailable.open()).rejects.toThrow();
    expect(mockDevice.fatalErrors).toBe(0);
    expect(mockDevice.keystore.size).toBe(0);
  });
});

describe('new installs', () => {
  it('forget an entry once it is deleted', async () => {
    const store = await EncryptedStore.open();
    store.write('settings', { payday: 1 });
    store.delete('settings');
    expect((await EncryptedStore.open()).read('settings')).toBeUndefined();
  });

  it('encrypt with all 16 key bytes drawn from the full 7-bit range', async () => {
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      mockDevice.keystore.clear();
      mockDevice.files.clear();
      await EncryptedStore.open();
      const key = Buffer.from(mockDevice.files.get('kira.default.v2')!.key, 'hex');
      expect(key).toHaveLength(16);
      key.forEach((b) => seen.add(b));
    }
    expect(seen.has(0)).toBe(false);
    expect(Math.max(...seen)).toBeLessThanOrEqual(0x7f);
    expect(seen.size).toBeGreaterThan(100); // Hex digits would give 16.
  });

  it('read their data back on the next launch', async () => {
    (await EncryptedStore.open()).write('settings', { payday: 1 });
    expect((await EncryptedStore.open()).read('settings')).toEqual({ payday: 1 });
    expect(mockDevice.files.has('kira.default')).toBe(false);
  });
});

describe('installs with a legacy key', () => {
  it('keep their data, and drop the legacy store and key on the following launch', async () => {
    installLegacy();
    const first = await EncryptedStore.open();
    expectAllEntries(first);
    expect(mockDevice.keystore.has(LEGACY_KEY_ID)).toBe(true);
    first.write('settings', { payday: 28 });

    const second = await EncryptedStore.open();
    expect(second.read('settings')).toEqual({ payday: 28 });
    expect(second.read('expenses')).toEqual(ENTRIES.expenses);
    expect(mockDevice.keystore.has(LEGACY_KEY_ID)).toBe(false);
    expect(mockDevice.files.get('kira.default')!.data.size).toBe(0);

    expect((await EncryptedStore.open()).read('settings')).toEqual({ payday: 28 });
  });

  it('lose nothing when killed at any point of the migration or the clean-up', async () => {
    for (const launchesBefore of [0, 1]) {
      let finished = false;
      for (let calls = 0; !finished; calls++) {
        mockDevice.keystore.clear();
        mockDevice.files.clear();
        installLegacy();
        for (let i = 0; i < launchesBefore; i++) {
          await EncryptedStore.open();
        }

        mockDevice.fuse = calls;
        await EncryptedStore.open().catch(() => undefined);
        finished = mockDevice.fuse > 0;
        mockDevice.fuse = Infinity;

        expectAllEntries(await EncryptedStore.open());
        expectAllEntries(await EncryptedStore.open());
        expect(mockDevice.keystore.has(LEGACY_KEY_ID)).toBe(false);
      }
    }
  });

  it('stay on the legacy store, writes included, while the new key cannot be saved', async () => {
    installLegacy();
    mockDevice.failOn = 'keystore.set';
    const store = await EncryptedStore.open();
    expectAllEntries(store);
    store.write('settings', { payday: 3 });

    mockDevice.failOn = null;
    expect((await EncryptedStore.open()).read('settings')).toEqual({ payday: 3 });
  });

  it('stay on the legacy store when the copy fails', async () => {
    installLegacy();
    mockDevice.failOn = 'mmkv.set';
    const store = await EncryptedStore.open();
    mockDevice.failOn = null;
    expectAllEntries(store);
    store.write('settings', { payday: 3 });
    expect((await EncryptedStore.open()).read('settings')).toEqual({ payday: 3 });
  });

  it('never go back to the stale legacy store once migrated', async () => {
    installLegacy();
    await EncryptedStore.open();
    mockDevice.failOn = 'keystore.get kira.store.encryptionKey.v2';
    await expect(EncryptedStore.open()).rejects.toThrow();
  });
});
