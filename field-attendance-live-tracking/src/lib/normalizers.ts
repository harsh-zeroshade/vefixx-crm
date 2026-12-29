import type { AttendanceRecord, AttendanceSummary, Employee, Site } from '../types';
import { toLocalDateKey } from './format';

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null;
}

export function pick(source: unknown, keys: string[]): any {
  if (!isRecord(source)) return undefined;
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

export function pickNumber(...values: unknown[]): number | null {
  for (const value of values) {
    if (typeof value === 'number' && isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      if (isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function unwrap(payload: unknown): any {
  if (!isRecord(payload)) return payload;
  const inner = payload.data;
  if (isRecord(inner)) return inner;
  return payload;
}

/** Accepts `{token}`, `{accessToken}`, `{access_token}`, `{jwt}` or `{data:{...}}`. */
export function extractTokens(payload: unknown): { access: string | null; refresh: string | null } {
  const root = unwrap(payload);
  const access = pick(root, ['token', 'accessToken', 'access_token', 'jwt', 'id_token']);
  const refresh = pick(root, ['refreshToken', 'refresh_token', 'refresh']);
  return {
    access: typeof access === 'string' ? access : null,
    refresh: typeof refresh === 'string' ? refresh : null,
  };
}

export function normalizeEmployee(raw: unknown, fallback?: Partial<Employee>): Employee {
  const root = unwrap(raw);
  const source = pick(root, ['employee', 'user', 'profile']) ?? root;
  const name =
    pick(source, ['name', 'full_name', 'fullName', 'employee_name']) ??
    [pick(source, ['first_name', 'firstName']), pick(source, ['last_name', 'lastName'])]
      .filter(Boolean)
      .join(' ') ??
    fallback?.name ??
    'Employee';
  return {
    id: String(pick(source, ['id', '_id', 'employee_id', 'employeeId', 'uuid']) ?? fallback?.id ?? 'unknown'),
    employeeCode: String(
      pick(source, ['employee_code', 'employeeCode', 'code', 'emp_id', 'employee_id']) ??
        fallback?.employeeCode ??
        '—'
    ),
    name: String(name || fallback?.name || 'Employee'),
    email: pick(source, ['email']) ?? fallback?.email,
    role: pick(source, ['role', 'designation', 'title', 'position']) ?? fallback?.role,
    phone: pick(source, ['phone', 'mobile', 'contact']) ?? fallback?.phone,
    designation: pick(source, ['designation', 'title', 'position']) ?? fallback?.designation ?? null,
    hourlyRate:
      pickNumber(
        pick(source, ['hourly_rate', 'hourlyRate', 'rate_per_hour', 'ratePerHour', 'wage']),
        fallback?.hourlyRate
      ) ?? 0,
    monthlyBaseSalary:
      pickNumber(pick(source, ['monthly_base_salary', 'monthlyBaseSalary', 'monthly_salary'])) ??
      fallback?.monthlyBaseSalary,
    faceEnrolled:
      typeof pick(source, ['face_enrolled', 'faceEnrolled']) === 'boolean'
        ? pick(source, ['face_enrolled', 'faceEnrolled'])
        : fallback?.faceEnrolled,
    faceEnrolledAt:
      pick(source, ['face_enrolled_at', 'faceEnrolledAt']) ?? fallback?.faceEnrolledAt ?? null,
    mustChangePassword:
      typeof pick(source, ['must_change_password', 'mustChangePassword']) === 'boolean'
        ? pick(source, ['must_change_password', 'mustChangePassword'])
        : fallback?.mustChangePassword,
    bankAccount: pick(source, ['bank_account', 'bankAccount']) ?? fallback?.bankAccount ?? null,
    bankIfsc: pick(source, ['bank_ifsc', 'bankIfsc', 'ifsc']) ?? fallback?.bankIfsc ?? null,
    bankFullName: pick(source, ['bank_account_name', 'bankAccountName', 'bankFullName']) ?? fallback?.bankFullName ?? null,
  };
}

export function normalizeSite(raw: unknown): Site | null {
  const root = unwrap(raw);
  const source = pick(root, ['site', 'assigned_site', 'assignedSite', 'location', 'work_site']) ?? root;

  let lat = pickNumber(pick(source, ['lat', 'latitude']));
  let lng = pickNumber(pick(source, ['lng', 'lon', 'long', 'longitude']));

  // GeoJSON style `{ coordinates: [lng, lat] }`
  const coords = pick(source, ['coordinates', 'coords', 'position', 'center', 'centre']);
  if (isRecord(coords)) {
    lat = lat ?? pickNumber(pick(coords, ['lat', 'latitude']));
    lng = lng ?? pickNumber(pick(coords, ['lng', 'lon', 'longitude']));
  } else if (Array.isArray(coords) && coords.length >= 2) {
    lng = lng ?? pickNumber(coords[0]);
    lat = lat ?? pickNumber(coords[1]);
  }

  const nested = pick(source, ['location', 'coordinates', 'center', 'centre', 'position']);
  if (isRecord(nested)) {
    lat = lat ?? pickNumber(pick(nested, ['lat', 'latitude']));
    lng = lng ?? pickNumber(pick(nested, ['lng', 'lon', 'longitude']));
  }

  if (lat === null || lng === null) return null;

  const radius =
    pickNumber(
      pick(source, [
        'allowed_radius_meters',
        'allowedRadiusMeters',
        'allowed_radius',
        'radius_meters',
        'radius',
        'geofence_radius',
        'geofence_radius_meters',
      ])
    ) ?? 100;

  const time = (keys: string[], fallback: string): string => {
    const value = pick(source, keys);
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.slice(0, 5)) ? value.slice(0, 5) : fallback;
  };

  return {
    id: String(pick(source, ['id', '_id', 'site_id', 'siteId']) ?? 'site'),
    name: String(pick(source, ['name', 'site_name', 'siteName', 'title']) ?? 'Assigned Site'),
    address: pick(source, ['address', 'location_address', 'formatted_address']),
    lat,
    lng,
    allowedRadiusMeters: radius,
    shiftStart: time(['shift_start_time', 'shiftStart'], '10:00'),
    lateAfter: time(['late_after_time', 'lateAfter'], '10:20'),
    lunchStart: time(['lunch_start_time', 'lunchStart'], '13:45'),
    lunchEnd: time(['lunch_end_time', 'lunchEnd'], '14:30'),
    shiftEnd: time(['shift_end_time', 'shiftEnd'], '19:00'),
    overtimeAfter: time(['overtime_after_time', 'overtimeAfter'], '19:30'),
  };
}

export interface MySiteResult {
  site: Site | null;
  hourlyRate: number | null;
  employee: Employee | null;
  /** True when the employee has an enrolled reference face; null when the backend did not say. */
  faceEnrolled: boolean | null;
  /** Open shift reported by the backend, if any (keeps mobile state in sync). */
  activeShift: { id: string | null; punchInAt: string } | null;
  /** Late/overtime counts for the current month, if the backend sent them. */
  summary: AttendanceSummary | null;
}

export function normalizeMySite(payload: unknown): MySiteResult {
  const root = unwrap(payload);
  const site = normalizeSite(root);
  const employeeRaw = pick(root, ['employee', 'user', 'profile']);
  const hourlyRate = pickNumber(
    pick(root, ['hourly_rate', 'hourlyRate', 'rate_per_hour', 'ratePerHour']),
    pick(employeeRaw, ['hourly_rate', 'hourlyRate', 'rate_per_hour'])
  );
  const activeRaw = pick(root, ['active_shift', 'activeShift']);
  const activePunchIn = pick(activeRaw, ['punch_in_time', 'punch_in_at', 'punchInAt', 'punch_in']);
  let activeShift: MySiteResult['activeShift'] = null;
  if (activePunchIn) {
    const when = new Date(String(activePunchIn));
    if (!isNaN(when.getTime())) {
      const idRaw = pick(activeRaw, ['id', 'attendance_log_id', 'attendanceId']);
      activeShift = { id: idRaw != null ? String(idRaw) : null, punchInAt: when.toISOString() };
    }
  }
  const faceEnrolledRaw = pick(employeeRaw, ['face_enrolled', 'faceEnrolled']);
  const summaryRaw = pick(root, ['attendance_summary', 'attendanceSummary']);
  const summary: AttendanceSummary | null = summaryRaw
    ? {
        month: String(pick(summaryRaw, ['month']) ?? ''),
        lateCount: pickNumber(pick(summaryRaw, ['late_count', 'lateCount'])) ?? 0,
        overtimeCount: pickNumber(pick(summaryRaw, ['overtime_count', 'overtimeCount'])) ?? 0,
        lateMinutes: pickNumber(pick(summaryRaw, ['late_minutes', 'lateMinutes'])) ?? 0,
        overtimeMinutes: pickNumber(pick(summaryRaw, ['overtime_minutes', 'overtimeMinutes'])) ?? 0,
      }
    : null;
  return {
    site,
    hourlyRate,
    employee: employeeRaw ? normalizeEmployee(employeeRaw) : null,
    faceEnrolled: typeof faceEnrolledRaw === 'boolean' ? faceEnrolledRaw : null,
    activeShift,
    summary,
  };
}

export function normalizeAttendance(raw: unknown): AttendanceRecord | null {
  const source = unwrap(raw);
  const record = pick(source, ['attendance', 'record', 'punch', 'shift']) ?? source;
  if (!isRecord(record)) return null;

  const punchIn = pick(record, [
    'punch_in_at',
    'punchInAt',
    'punch_in',
    'punchIn',
    'clock_in',
    'clockIn',
    'check_in_time',
    'checkInTime',
    'start_time',
    'startTime',
    'in_time',
  ]);
  if (!punchIn) return null;

  const punchOut = pick(record, [
    'punch_out_at',
    'punchOutAt',
    'punch_out',
    'punchOut',
    'clock_out',
    'clockOut',
    'check_out_time',
    'checkOutTime',
    'end_time',
    'endTime',
    'out_time',
  ]);

  const inDate = new Date(String(punchIn));
  const outDate = punchOut ? new Date(String(punchOut)) : null;

  let totalHours = pickNumber(
    pick(record, ['total_hours', 'totalHours', 'hours_worked', 'worked_hours', 'duration_hours', 'hours'])
  );
  if (totalHours === null && outDate && !isNaN(outDate.getTime()) && !isNaN(inDate.getTime())) {
    totalHours = Math.max(0, (outDate.getTime() - inDate.getTime()) / 3_600_000);
  }

  const earned = pickNumber(
    pick(record, [
      'earned_salary',
      'earnedSalary',
      'daily_salary',
      'dailySalary',
      'salary',
      'earnings',
      'amount',
      'pay',
      'wage',
    ])
  );

  const dateValue = pick(record, ['date', 'work_date', 'day']);
  const date =
    typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateValue)
      ? dateValue.slice(0, 10)
      : isNaN(inDate.getTime())
      ? toLocalDateKey(new Date())
      : toLocalDateKey(inDate);

  return {
    id: String(pick(record, ['id', '_id', 'attendance_id', 'attendanceId', 'uuid']) ?? `att_${date}`),
    date,
    punchInAt: isNaN(inDate.getTime()) ? String(punchIn) : inDate.toISOString(),
    punchOutAt: outDate && !isNaN(outDate.getTime()) ? outDate.toISOString() : null,
    totalHours: totalHours ?? 0,
    earnedSalary: earned ?? 0,
    siteName: pick(record, ['site_name', 'siteName', 'site']) ?? undefined,
    status: punchOut ? 'completed' : 'active',
  };
}

export function normalizeHistory(payload: unknown): AttendanceRecord[] {
  const root = unwrap(payload);
  const list =
    (Array.isArray(root) ? root : undefined) ??
    pick(root, ['records', 'history', 'items', 'attendance', 'list', 'results']);
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => normalizeAttendance(item))
    .filter((item): item is AttendanceRecord => item !== null)
    .sort((a, b) => (a.punchInAt < b.punchInAt ? 1 : -1));
}

/** Pulls the exact rejection text a Node/Express backend returned. */
export function extractBackendError(payload: unknown): {
  code: string | null;
  message: string | null;
} {
  if (typeof payload === 'string' && payload.trim()) {
    return { code: null, message: payload.trim().slice(0, 400) };
  }
  if (!isRecord(payload)) return { code: null, message: null };

  const root = unwrap(payload);
  let rawCode = pick(root, ['code', 'error_code', 'errorCode', 'type', 'status_code']);
  // Express APIs often put the error code in `error`, e.g. { error: 'EMAIL_NOT_VERIFIED' }.
  if (!rawCode && typeof root.error === 'string' && /^[A-Z][A-Z0-9_]*$/.test(root.error)) {
    rawCode = root.error;
  }
  let rawMessage = pick(root, ['message', 'error', 'msg', 'detail', 'reason', 'description']);

  if (isRecord(rawMessage)) {
    rawMessage = pick(rawMessage, ['message', 'detail', 'reason']) ?? null;
  }
  if (Array.isArray(rawMessage)) {
    rawMessage = rawMessage
      .map((item) => (isRecord(item) ? pick(item, ['message', 'msg']) ?? JSON.stringify(item) : String(item)))
      .join(', ');
  }
  if (rawMessage === undefined && Array.isArray(root.errors)) {
    rawMessage = root.errors
      .map((item: unknown) => (isRecord(item) ? pick(item, ['message', 'msg']) ?? JSON.stringify(item) : String(item)))
      .join(', ');
  }

  return {
    code: typeof rawCode === 'string' ? rawCode : rawCode != null ? String(rawCode) : null,
    message: rawMessage != null ? String(rawMessage) : null,
  };
}