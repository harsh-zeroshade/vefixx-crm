import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Secure credential storage.
 *
 * On device the JWT pair lives in the OS keychain / keystore through expo-secure-store.
 * On web (preview builds) SecureStore is unavailable, so we fall back to AsyncStorage
 * and flag the session as non-hardware-backed in the diagnostics screen.
 */
export const isHardwareSecureStorage = Platform.OS !== 'web';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const SECURE_KEYS = {
  accessToken: 'fieldpulse.jwt.access',
  refreshToken: 'fieldpulse.jwt.refresh',
  employee: 'fieldpulse.employee',
} as const;

export const STORAGE_KEYS = {
  config: 'fieldpulse.config.v1',
  shift: 'fieldpulse.shift.v1',
  historyCache: 'fieldpulse.history.v1',
  socketQueue: 'fieldpulse.socket.queue.v1',
  firstRunDone: 'fieldpulse.firstrun.v1',
} as const;

export async function secureSet(key: string, value: string): Promise<void> {
  if (isHardwareSecureStorage) {
    try {
      await SecureStore.setItemAsync(key, value, SECURE_OPTIONS);
      return;
    } catch {
      // fall through to AsyncStorage (e.g. keychain unavailable on a fresh simulator)
    }
  }
  await AsyncStorage.setItem(key, value);
}

export async function secureGet(key: string): Promise<string | null> {
  if (isHardwareSecureStorage) {
    try {
      const value = await SecureStore.getItemAsync(key);
      if (value !== null) return value;
    } catch {
      // fall through
    }
  }
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function secureDelete(key: string): Promise<void> {
  if (isHardwareSecureStorage) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // ignore
    }
  }
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export async function storageSet(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

export async function storageGet(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function storageDelete(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // ignore
  }
}