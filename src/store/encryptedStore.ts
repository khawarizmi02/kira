// Encrypted-at-rest local store (T1).
//
// Local-first and on-device only: no cloud, no network, no bank integration.
// Domain entities are persisted to an MMKV store whose contents are encrypted
// with a per-install key. The key itself is generated once and held in the
// platform secure keystore (Expo SecureStore → iOS Keychain / Android Keystore),
// so the on-disk data is unreadable without the hardware-backed key.

import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { TurboModuleRegistry } from 'react-native';
import type { MMKV } from 'react-native-mmkv';

// The first release passed MMKV a 64-character hex string. MMKV 3 encrypted with
// AES-128 and silently ignored everything past the key's 16th byte, so only 16
// hex characters (64 bits) counted. That key and its store are now only read,
// to migrate installs that have them.
const LEGACY_KEY_ID = 'kira.store.encryptionKey';
const KEY_ID = 'kira.store.encryptionKey.v2';

const KEY_LENGTH = 16;

/** Set inside the new store once every legacy entry has been copied into it. */
const MIGRATED_MARKER = 'kira.store.migratedFromLegacyKey';

/**
 * Sixteen random characters in U+0001–U+007F: about 112 bits, close to the most
 * MMKV's string API can carry. It hands AES the key's UTF-8 bytes, so a
 * character past U+007F would take two of the sixteen, and NUL is excluded
 * because MMKV treats it as the end of the key when it reads one back.
 */
function generateKey(): string {
  let key = '';
  while (key.length < KEY_LENGTH) {
    for (const byte of Crypto.getRandomBytes(KEY_LENGTH)) {
      const code = byte & 0x7f;
      if (code !== 0 && key.length < KEY_LENGTH) {
        key += String.fromCharCode(code);
      }
    }
  }
  return key;
}

// Kept as hex in the keystore, since the key contains control characters.
function toHex(key: string): string {
  return Array.from(key, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): string {
  return (hex.match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join('');
}

/**
 * MMKV is built on Nitro, which throws as soon as it is loaded on a host without
 * its native side, such as Expo Go. Metro reports that as fatal even inside a
 * try/catch, so check first and load MMKV only when it is used.
 */
function assertMMKVAvailable(): void {
  if (TurboModuleRegistry.get('NitroModules') === null) {
    throw new Error('MMKV is not available on this host');
  }
}

/** Only safe after `assertMMKVAvailable`; required inline so importing this file is. */
function openMMKV(id: string, encryptionKey: string): MMKV {
  const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
  return createMMKV({ id, encryptionKey });
}

async function readEncryptionKey(): Promise<string | null> {
  const hex = await SecureStore.getItemAsync(KEY_ID);
  return hex ? fromHex(hex) : null;
}

async function createEncryptionKey(): Promise<string> {
  const key = generateKey();
  await SecureStore.setItemAsync(KEY_ID, toHex(key), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return key;
}

/**
 * Bring a legacy store's data under the new key.
 *
 * Copies into a separate store rather than using MMKV's `recrypt`, which
 * rewrites the file in place: killed midway, it leaves a file neither key can
 * read. Here the legacy store is untouched until the copy is complete, and the
 * marker is written last, so an interrupted copy simply starts over.
 *
 * The legacy store and key are removed on the *next* open, not this one. MMKV
 * leaves flushing to the OS, so a power cut soon after the copy could still
 * lose it; the marker would go with it and the legacy data be copied again.
 */
async function openMigrated(id: string, legacyKey: string): Promise<MMKV> {
  // Only these bytes ever counted, and MMKV 4 documents them as the most it takes.
  const openLegacy = () => openMMKV(id, legacyKey.slice(0, KEY_LENGTH));

  // Fall back to the legacy store only where the migration is known not to have
  // finished. After that it is stale and due to be cleared, so a failure to read
  // the new key has to surface rather than send new entries there.
  let key = await readEncryptionKey();
  if (key === null) {
    try {
      key = await createEncryptionKey();
    } catch {
      return openLegacy();
    }
  }

  const store = openMMKV(currentId(id), key);
  if (!store.contains(MIGRATED_MARKER)) {
    const legacy = openLegacy();
    try {
      copyAll(legacy, store);
      return store;
    } catch {
      return legacy; // Still whole; try again next time.
    }
  }

  try {
    openLegacy().clearAll();
    await SecureStore.deleteItemAsync(LEGACY_KEY_ID);
  } catch {
    // The data is safe in the new store; clean up on a later open instead.
  }
  return store;
}

function copyAll(from: MMKV, to: MMKV): void {
  to.clearAll(); // Whatever an interrupted attempt left behind.
  for (const key of from.getAllKeys()) {
    const value = from.getString(key); // EncryptedStore only writes strings.
    if (value === undefined) {
      throw new Error(`Could not read "${key}" from the legacy store`);
    }
    to.set(key, value);
    if (to.getString(key) !== value) {
      throw new Error(`Could not copy "${key}" to the new store`);
    }
  }
  to.set(MIGRATED_MARKER, true);
}

// A separate file from the legacy store's, which has the bare id.
function currentId(id: string): string {
  return `${id}.v2`;
}

/** A minimal typed key→JSON store over an encrypted MMKV instance. */
export class EncryptedStore {
  private constructor(private readonly mmkv: MMKV) {}

  /**
   * Open (or create) the encrypted store. Call once at app start. Rejects where
   * MMKV isn't available, such as Expo Go.
   */
  static async open(id = 'kira.default'): Promise<EncryptedStore> {
    assertMMKVAvailable();
    const legacyKey = await SecureStore.getItemAsync(LEGACY_KEY_ID);
    if (legacyKey) {
      return new EncryptedStore(await openMigrated(id, legacyKey));
    }
    const encryptionKey = (await readEncryptionKey()) ?? (await createEncryptionKey());
    return new EncryptedStore(openMMKV(currentId(id), encryptionKey));
  }

  read<T>(key: string): T | undefined {
    const raw = this.mmkv.getString(key);
    return raw === undefined ? undefined : (JSON.parse(raw) as T);
  }

  write<T>(key: string, value: T): void {
    this.mmkv.set(key, JSON.stringify(value));
  }

  delete(key: string): void {
    this.mmkv.remove(key);
  }
}
