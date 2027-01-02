import type {
  AttendanceLog,
  BillingSummary,
  DailyTask,
  DailyTaskStatus,
  DashboardData,
  GeofenceAlert,
  InsightsData,
  LiveLocationsResponse,
  PaymentOrder,
  PayrollData,
  Project,
  ProjectStatus,
  SimulateResult,
  Site,
  User,
} from './types';

const TOKEN_KEY = 'geopulse_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  body: Record<string, unknown> | null;

  constructor(status: number, code: string, message: string, body: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

// Short-lived GET cache + in-flight de-duplication.
// Several dashboard widgets poll at the same time; this stops them from sending
// duplicate requests for the same URL within a few seconds.
const GET_CACHE_TTL_MS = 4_000;
const responseCache = new Map<string, { exp: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

export function clearApiCache(): void {
  responseCache.clear();
}

async function runApi<T>(path: string, options: RequestInit = {}, method: string): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> | undefined) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);
  let res: Response;
  try {
    res = await fetch(path, { ...options, headers, signal: controller.signal });
  } catch (err) {
    window.clearTimeout(timeout);
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(0, 'TIMEOUT', 'The server took too long to answer. Please try again.');
    }
    throw new ApiError(0, 'NETWORK_ERROR', 'Network error — could not reach the API. Check your connection and retry.');
  }
  window.clearTimeout(timeout);

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  const body = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;

  if (!res.ok) {
    if (res.status === 401 && !path.includes('/api/auth/login')) {
      setToken(null);
      window.dispatchEvent(new Event('geopulse:unauthorized'));
    }
    const code = typeof body.error === 'string' ? body.error : 'REQUEST_FAILED';
    const message =
      typeof body.message === 'string'
        ? body.message
        : Array.isArray(body.details) && body.details.length
          ? String((body.details[0] as { message?: string }).message || code)
          : res.status === 404
            ? 'Endpoint not found (404). Refresh the page and try again.'
            : `Request failed (${res.status})`;
    throw new ApiError(res.status, code, message, body);
  }
  if (method !== 'GET') clearApiCache();
  return data as T;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') return runApi<T>(path, options, method);

  const key = `${getToken() || ''}|${path}`;
  const cached = responseCache.get(key);
  if (cached && cached.exp > Date.now()) return cached.data as T;
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const request = runApi<T>(path, options, method)
    .then((data) => {
      if (responseCache.size > 200) responseCache.clear();
      responseCache.set(key, { exp: Date.now() + GET_CACHE_TTL_MS, data });
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, request);
  return request;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}

export interface SitePayload {
  name: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  standard_shift_hours?: number;
  shift_start_time?: string;
  late_after_time?: string;
  lunch_start_time?: string;
  lunch_end_time?: string;
  shift_end_time?: string;
  overtime_after_time?: string;
  employee_ids?: number[];
}

export interface EmployeePayload {
  full_name: string;
  email: string;
  password: string;
  phone?: string | null;
  employee_code?: string | null;
  bank_account?: string | null;
  bank_ifsc?: string | null;
  bank_account_name?: string | null;
  site_id?: number | null;
  monthly_base_salary: number;
  standard_shift_hours?: number;
}

export interface EmployeeUpdatePayload {
  id: number;
  full_name?: string;
  phone?: string | null;
  employee_code?: string | null;
  bank_account?: string | null;
  bank_ifsc?: string | null;
  bank_account_name?: string | null;
  site_id?: number | null;
  monthly_base_salary?: number;
  standard_shift_hours?: number;
  is_active?: boolean;
  reset_face?: boolean;
}

export interface ProjectPayload {
  id?: number;
  name: string;
  code?: string | null;
  description?: string | null;
  site_id?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  status?: ProjectStatus;
}

export interface DailyTaskPayload {
  id?: number;
  title: string;
  description?: string | null;
  project_id?: number | null;
  assigned_to?: number | null;
  task_date?: string | null;
  status?: DailyTaskStatus;
}

export interface VerifyEmailResponse {
  verified: boolean;
  type: 'user' | 'company';
  token?: string;
  user?: User;
}

export const endpoints = {
  login: (email: string, password: string) =>
    api<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => api<{ user: User }>('/api/auth/me'),
  profile: () =>
    api<{ user: User; company: { id: number; name: string; email: string; phone: string | null; industry: string | null; created_at?: string } | null }>(
      '/api/auth/profile'
    ),
  updateProfile: (payload: { full_name?: string; phone?: string | null }) =>
    api<{ ok: boolean; user: User }>('/api/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    api<{ ok: boolean; message: string; user: User }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyEmail: (email: string, code: string) =>
    api<VerifyEmailResponse>('/api/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    }),
  sendVerificationCode: (email: string) =>
    api<{ ok: boolean; sent: boolean; delivered: boolean; message?: string }>('/api/auth/email/send', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  dashboard: () => api<DashboardData>('/api/admin/dashboard'),

  listSites: () => api<{ sites: Site[] }>('/api/admin/sites'),
  reverseGeocode: (lat: number, lng: number) =>
    api<{ address: string }>(`/api/admin/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`),
  geocodePlace: (q: string) =>
    api<{ results: { display_name: string; lat: number; lng: number }[] }>(`/api/admin/geocode?q=${encodeURIComponent(q)}`),
  createSite: (payload: SitePayload) =>
    api<{ site: Site; sites: Site[] }>('/api/admin/sites', { method: 'POST', body: JSON.stringify(payload) }),
  updateSite: (payload: SitePayload & { id: number }) =>
    api<{ site: Site; sites: Site[] }>('/api/admin/sites', { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSite: (id: number) => api<{ ok: boolean }>(`/api/admin/sites?id=${id}`, { method: 'DELETE' }),

  listEmployees: () => api<{ employees: User[] }>('/api/admin/employees'),
  createEmployee: (payload: EmployeePayload) =>
    api<{ user: User }>('/api/auth/register-employee', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployee: (payload: EmployeeUpdatePayload) =>
    api<{ employee: User; employees: User[] }>('/api/admin/employees', { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEmployee: (id: number) => api<{ ok: boolean }>(`/api/admin/employees?id=${id}`, { method: 'DELETE' }),
  resetEmployeeFace: (id: number) =>
    api<{ employee: User; employees: User[] }>('/api/admin/employees', { method: 'PUT', body: JSON.stringify({ id, reset_face: true }) }),

  liveLocations: () => api<LiveLocationsResponse>('/api/admin/live-locations'),
  simulatePing: (userId: number, mode: string) =>
    api<SimulateResult>('/api/admin/simulate-ping', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId, mode }),
    }),

  attendanceLogs: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return api<{ logs: AttendanceLog[]; count: number }>(`/api/admin/attendance-logs?${qs.toString()}`);
  },
  updateAttendanceLog: (payload: { id: number; break_hours: number }) =>
    api<{ log: AttendanceLog }>('/api/admin/attendance-logs', { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAttendanceLog: (id: number) =>
    api<{ ok: boolean }>(`/api/admin/attendance-logs?id=${id}`, { method: 'DELETE' }),

  listProjects: () => api<{ projects: Project[] }>('/api/admin/projects'),
  createProject: (payload: ProjectPayload) =>
    api<{ project: Project; projects: Project[] }>('/api/admin/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProject: (payload: ProjectPayload & { id: number }) =>
    api<{ project: Project; projects: Project[] }>('/api/admin/projects', { method: 'PUT', body: JSON.stringify(payload) }),
  deleteProject: (id: number) => api<{ ok: boolean }>(`/api/admin/projects?id=${id}`, { method: 'DELETE' }),

  listDailyTasks: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const q = qs.toString();
    return api<{ tasks: DailyTask[] }>(`/api/admin/daily-tasks${q ? `?${q}` : ''}`);
  },
  createDailyTask: (payload: DailyTaskPayload) =>
    api<{ task: DailyTask; tasks: DailyTask[] }>('/api/admin/daily-tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateDailyTask: (payload: Partial<DailyTaskPayload> & { id: number }) =>
    api<{ task: DailyTask; tasks: DailyTask[] }>('/api/admin/daily-tasks', { method: 'PUT', body: JSON.stringify(payload) }),
  deleteDailyTask: (id: number) => api<{ ok: boolean }>(`/api/admin/daily-tasks?id=${id}`, { method: 'DELETE' }),

  payroll: (month: string) => api<PayrollData>(`/api/admin/payroll?month=${encodeURIComponent(month)}`),
  insights: () => api<InsightsData>('/api/admin/insights'),

  billingSummary: () => api<BillingSummary>('/api/billing/summary'),
  createBillingOrder: (plan_id: number, months: number) =>
    api<{ order: PaymentOrder; checkout_url: string; billing_month: string }>('/api/billing/order', {
      method: 'POST',
      body: JSON.stringify({ plan_id, months }),
    }),
  billingOrder: (order_id: string) =>
    api<{ order: PaymentOrder }>(`/api/billing/order?order_id=${encodeURIComponent(order_id)}`),
  geofenceAlerts: (limit = 50, scope: 'today' | 'all' = 'all') =>
    api<{ alerts: GeofenceAlert[]; count: number }>(`/api/admin/geofence-alerts?limit=${limit}&scope=${scope}`),
};
