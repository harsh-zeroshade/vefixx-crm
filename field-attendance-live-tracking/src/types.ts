export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  email?: string;
  role?: string;
  designation?: string | null;
  phone?: string;
  hourlyRate: number;
  monthlyBaseSalary?: number;
  faceEnrolled?: boolean;
  faceEnrolledAt?: string | null;
  mustChangePassword?: boolean;
  bankAccount?: string | null;
  bankIfsc?: string | null;
  bankFullName?: string | null;
}

export type DailyTaskStatus = 'pending' | 'in_progress' | 'completed';

export interface DailyTask {
  id: number;
  title: string;
  description?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  project_code?: string | null;
  task_date: string;
  status: DailyTaskStatus;
  self_assigned?: boolean;
  created_at?: string;
  completed_at?: string | null;
}

export interface Site {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lng: number;
  allowedRadiusMeters: number;
  /** Office hours for this site (IST, 'HH:MM'). */
  shiftStart?: string;
  lateAfter?: string;
  lunchStart?: string;
  lunchEnd?: string;
  shiftEnd?: string;
  overtimeAfter?: string;
}

export interface AttendanceRecord {
  id: string;
  /** YYYY-MM-DD (local day of the punch-in) */
  date: string;
  punchInAt: string;
  punchOutAt: string | null;
  totalHours: number;
  earnedSalary: number;
  siteName?: string;
  status: 'active' | 'completed';
}

export interface AttendanceSummary {
  month: string;
  lateCount: number;
  overtimeCount: number;
  lateMinutes: number;
  overtimeMinutes: number;
}

export interface ShiftState {
  attendanceId: string | null;
  punchInAt: string;
  siteId: string;
  siteName: string;
  trackingMode: TrackingMode;
}

export type TrackingMode = 'background' | 'foreground' | 'none';

export interface LocationFix {
  lat: number;
  lng: number;
  accuracy: number | null;
  altitude: number | null;
  speed: number | null;
  heading: number | null;
  mocked: boolean;
  timestamp: number;
  source: 'device' | 'simulated';
}

export interface SelfiePhoto {
  uri: string;
  width?: number;
  height?: number;
  capturedAt: number;
}

export type PunchMode = 'in' | 'out';

export type LoginField = 'email' | 'employee_id' | 'username';

// ─── Leave ───────────────────────────────────────────────────────────────────

export type LeaveType = 'sick' | 'casual' | 'earned' | 'unpaid' | 'other';

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveApplication {
  id: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  appliedAt: string; // ISO timestamp
  reviewedAt?: string | null;
  reviewerNote?: string | null;
}

export interface LeaveBalance {
  sick: number;
  casual: number;
  earned: number;
}

export interface RuntimeConfig {
  baseUrl: string;
  socketPath: string;
  loginField: LoginField;
}

export interface PermissionSnapshot {
  camera: PermissionState;
  locationForeground: PermissionState;
  locationBackground: PermissionState;
}

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';