import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Employee } from '../types';
import { ApiError, apiPost, setUnauthorizedHandler, toApiError } from '../lib/apiClient';
import { authStore } from '../lib/authStore';
import { extractTokens, normalizeEmployee } from '../lib/normalizers';
import { SECURE_KEYS, secureGet, secureSet } from '../lib/storage';
import { getRuntimeConfig } from '../lib/runtimeConfig';
import { connectSocket, disconnectSocket, resetSocketState } from '../lib/socketService';
import { stopShiftTracking } from '../lib/tracking';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  employee: Employee | null;
  token: string | null;
  login: (identifier: string, password: string) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendVerification: (email: string) => Promise<{ message?: string; delivered?: boolean }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ message?: string; delivered?: boolean }>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<{ message?: string }>;
  logout: (notice?: string) => Promise<void>;
  sessionNotice: string | null;
  clearNotice: () => void;
  patchEmployee: (patch: Partial<Employee>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await authStore.hydrate();
      const storedEmployee = await secureGet(SECURE_KEYS.employee);
      if (!mounted) return;
      if (authStore.accessToken && storedEmployee) {
        try {
          setEmployee(JSON.parse(storedEmployee) as Employee);
        } catch {
          setEmployee(null);
        }
        setToken(authStore.accessToken);
        setStatus('authenticated');
        connectSocket();
      } else {
        await authStore.clear();
        setStatus('unauthenticated');
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const logout = useCallback(async (notice?: string) => {
    await stopShiftTracking();
    disconnectSocket();
    resetSocketState();
    await authStore.clear();
    setEmployee(null);
    setToken(null);
    setSessionNotice(notice ?? null);
    setStatus('unauthenticated');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout('Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const completeSession = useCallback(async (response: unknown, path: string) => {
    const tokens = extractTokens(response);
    if (!tokens.access) {
      throw new ApiError({
        message: 'The login response did not contain an access token.',
        kind: 'server',
        path,
      });
    }

    const normalized = normalizeEmployee(response);
    await authStore.setTokens(tokens.access, tokens.refresh);
    await secureSet(SECURE_KEYS.employee, JSON.stringify(normalized));

    setEmployee(normalized);
    setToken(tokens.access);
    setSessionNotice(null);
    setStatus('authenticated');
    connectSocket();
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const config = getRuntimeConfig();
    const id = identifier.trim();
    // The live API only accepts `email`. Always send it, and also send the
    // field the user selected in Backend Connection.
    const payload: Record<string, string> = { password, email: id };
    payload[config.loginField] = id;

    const response = await apiPost<unknown>('/api/auth/login', payload, {
      skipAuth: true,
      timeoutMs: 20_000,
    });

    await completeSession(response, '/api/auth/login');
  }, [completeSession]);

  const verifyEmail = useCallback(async (email: string, code: string) => {
    const response = await apiPost<unknown>(
      '/api/auth/email/verify',
      { email, code },
      { skipAuth: true, timeoutMs: 20_000 }
    );
    await completeSession(response, '/api/auth/email/verify');
  }, [completeSession]);

  const resendVerification = useCallback(async (email: string) => {
    return apiPost<{ message?: string; delivered?: boolean }>(
      '/api/auth/email/send',
      { email },
      { skipAuth: true, timeoutMs: 20_000 }
    );
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    return apiPost<{ message?: string; delivered?: boolean }>(
      '/api/auth/password/forgot',
      { email: email.trim().toLowerCase() },
      { skipAuth: true, timeoutMs: 20_000 }
    );
  }, []);

  const resetPassword = useCallback(async (email: string, code: string, newPassword: string) => {
    return apiPost<{ message?: string }>(
      '/api/auth/password/reset',
      { email: email.trim().toLowerCase(), code, new_password: newPassword },
      { skipAuth: true, timeoutMs: 20_000 }
    );
  }, []);

  const patchEmployee = useCallback((patch: Partial<Employee>) => {
    setEmployee((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      void secureSet(SECURE_KEYS.employee, JSON.stringify(next));
      return next;
    });
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await apiPost<unknown>(
      '/api/auth/change-password',
      { current_password: currentPassword, new_password: newPassword },
      { timeoutMs: 20_000 }
    );
    patchEmployee({ mustChangePassword: false });
  }, [patchEmployee]);

  const clearNotice = useCallback(() => setSessionNotice(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      employee,
      token,
      login,
      verifyEmail,
      resendVerification,
      changePassword,
      requestPasswordReset,
      resetPassword,
      logout,
      sessionNotice,
      clearNotice,
      patchEmployee,
    }),
    [status, employee, token, login, verifyEmail, resendVerification, changePassword, requestPasswordReset, resetPassword, logout, sessionNotice, clearNotice, patchEmployee]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function describeLoginError(error: unknown): string {
  const apiError = toApiError(error);
  return apiError.backendMessage ?? apiError.message;
}