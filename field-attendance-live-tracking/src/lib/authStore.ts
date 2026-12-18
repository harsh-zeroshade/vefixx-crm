import { SECURE_KEYS, secureDelete, secureGet, secureSet } from './storage';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let hydrated = false;

/**
 * In-memory mirror of the JWT pair persisted in secure storage.
 * The API client reads from here synchronously on every request.
 */
export const authStore = {
  get accessToken(): string | null {
    return accessToken;
  },
  get refreshToken(): string | null {
    return refreshToken;
  },
  get isHydrated(): boolean {
    return hydrated;
  },

  async hydrate(): Promise<void> {
    accessToken = await secureGet(SECURE_KEYS.accessToken);
    refreshToken = await secureGet(SECURE_KEYS.refreshToken);
    hydrated = true;
  },

  async setTokens(access: string | null, refresh: string | null = null): Promise<void> {
    accessToken = access;
    refreshToken = refresh;
    if (access) await secureSet(SECURE_KEYS.accessToken, access);
    else await secureDelete(SECURE_KEYS.accessToken);
    if (refresh) await secureSet(SECURE_KEYS.refreshToken, refresh);
    else await secureDelete(SECURE_KEYS.refreshToken);
  },

  async clear(): Promise<void> {
    accessToken = null;
    refreshToken = null;
    await secureDelete(SECURE_KEYS.accessToken);
    await secureDelete(SECURE_KEYS.refreshToken);
    await secureDelete(SECURE_KEYS.employee);
  },
};