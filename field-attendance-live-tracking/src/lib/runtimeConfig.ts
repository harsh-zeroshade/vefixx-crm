import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { RuntimeConfig } from '../types';
import { STORAGE_KEYS } from './storage';

const ENV_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '' : 'https://vefixx.com')).trim();

/**
 * Default live server URL.
 * Web dev uses the local Express server. A phone uses the LAN IP of this PC,
 * so the PC server must run and the phone must be on the same Wi-Fi.
 * You can change this URL in Backend Connection on the login or profile screen.
 */
export const DEFAULT_API_URL =
  Platform.OS === 'web'
    ? 'http://localhost:4000'
    : 'https://vefixx.com';

const DEFAULTS: RuntimeConfig = {
  baseUrl: ENV_BASE_URL || DEFAULT_API_URL,
  socketPath: '/socket.io',
  loginField: 'email',
};

let config: RuntimeConfig = { ...DEFAULTS };
let hydrated = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  return trimmed || DEFAULTS.baseUrl;
}

function normalizeConfig(patch: Partial<RuntimeConfig>, base: RuntimeConfig): RuntimeConfig {
  return {
    baseUrl: normalizeBaseUrl(
      typeof patch.baseUrl === 'string' ? patch.baseUrl : base.baseUrl
    ),
    socketPath:
      typeof patch.socketPath === 'string' && patch.socketPath.trim()
        ? patch.socketPath.trim()
        : base.socketPath,
    loginField:
      patch.loginField === 'employee_id' ||
      patch.loginField === 'username' ||
      patch.loginField === 'email'
        ? patch.loginField
        : base.loginField,
  };
}

export function getRuntimeConfig(): RuntimeConfig {
  return config;
}

export async function hydrateRuntimeConfig(): Promise<RuntimeConfig> {
  if (hydrated) return config;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.config);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RuntimeConfig>;
      config = normalizeConfig(parsed, DEFAULTS);
    }
  } catch {
    config = { ...DEFAULTS };
  }

  // A build-time API URL overrides the saved value.
  if (ENV_BASE_URL) {
    config.baseUrl = normalizeBaseUrl(ENV_BASE_URL);
  } else if (Platform.OS !== 'web') {
    // Migrate installs that still point at an old LAN/localhost/vercel backend.
    const saved = config.baseUrl.toLowerCase();
    if (
      saved.includes('localhost') ||
      saved.includes('127.0.0.1') ||
      saved.includes('vercel.app') ||
      /^https?:\/\/(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(saved)
    ) {
      config.baseUrl = DEFAULT_API_URL;
    }
  }

  hydrated = true;
  emit();
  return config;
}

export async function updateRuntimeConfig(
  patch: Partial<RuntimeConfig>
): Promise<RuntimeConfig> {
  config = normalizeConfig(patch, config);
  emit();
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
  } catch {
    // ignore
  }
  return config;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRuntimeConfig(): RuntimeConfig {
  return useSyncExternalStore(subscribe, getRuntimeConfig, getRuntimeConfig);
}

/** Absolute REST URL for a path such as `/api/employee/my-site`. */
export function buildUrl(path: string): string {
  const base = config.baseUrl.replace(/\/+$/, '');
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

/** socket.io server origin (strips a trailing `/api` if the REST base includes it). */
export function socketOrigin(): string {
  const base = config.baseUrl.replace(/\/+$/, '');
  return base.replace(/\/api$/, '');
}

export const isWeb = Platform.OS === 'web';
