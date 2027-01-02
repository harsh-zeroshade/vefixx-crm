export type Role = 'ADMIN' | 'EMPLOYEE';
export type AttendanceStatus = 'PUNCHED_IN' | 'COMPLETED' | 'ABSENT';
export type AlertReason = 'OUT_OF_GEOFENCE' | 'MOCKED_LOCATION' | 'LOW_GPS_ACCURACY' | string;

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
  designation?: string | null;
  company_id?: number | null;
  must_change_password?: boolean;
  employee_code: string | null;
  bank_account: string | null;
  bank_ifsc: string | null;
  bank_account_name: string | null;
  site_id: number | null;
  monthly_base_salary: number;
  standard_shift_hours: number;
  is_active: boolean;
  created_at?: string;
  site_name?: string | null;
  active_shift_id?: number | null;
  active_punch_in_time?: string | null;
  face_enrolled?: boolean;
  face_enrolled_at?: string | null;
}

export interface AssignedEmployee {
  id: number;
  full_name: string;
  employee_code: string | null;
  email: string;
}

export interface Site {
  id: number;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  standard_shift_hours: number;
  shift_start_time: string;
  late_after_time: string;
  lunch_start_time: string;
  lunch_end_time: string;
  shift_end_time: string;
  overtime_after_time: string;
  is_active: boolean;
  created_at?: string;
  assigned_count?: number;
  active_count?: number;
  assigned_employees?: AssignedEmployee[];
}

export interface AttendanceLog {
  id: number;
  user_id: number;
  site_id: number | null;
  work_date: string;
  status: AttendanceStatus;
  punch_in_time: string | null;
  punch_in_lat: number | null;
  punch_in_lng: number | null;
  punch_in_distance_meters: number | null;
  punch_in_accuracy: number | null;
  punch_in_selfie_url: string | null;
  punch_out_time: string | null;
  punch_out_lat: number | null;
  punch_out_lng: number | null;
  punch_out_distance_meters: number | null;
  punch_out_accuracy: number | null;
  punch_out_selfie_url: string | null;
  break_hours: number;
  net_working_hours: number | null;
  hourly_rate: number | null;
  daily_earned_salary: number | null;
  employee_name?: string;
  employee_code?: string | null;
  employee_email?: string | null;
  site_name?: string;
  site_allowed_radius?: number | null;
  site_latitude?: number | null;
  site_longitude?: number | null;
  last_event_at?: string;
  is_synthetic?: boolean;
}

export interface GeofenceAlert {
  id: number;
  user_id: number;
  site_id: number | null;
  lat: number | null;
  lng: number | null;
  distance_meters: number | null;
  allowed_radius: number | null;
  reason: AlertReason;
  gps_accuracy: number | null;
  created_at: string;
  employee_name?: string;
  employee_code?: string | null;
  site_name?: string;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  battery: number | null;
  recorded_at: string;
  kind: string;
}

export interface LiveStaff {
  attendance_id: number;
  user_id: number;
  full_name: string;
  employee_code: string | null;
  phone?: string | null;
  site_id: number | null;
  site_name: string;
  site_latitude: number | null;
  site_longitude: number | null;
  allowed_radius_meters: number | null;
  punch_in_time: string;
  punch_in_distance_meters: number | null;
  punch_in_selfie_url: string | null;
  last_ping: { lat: number; lng: number; battery: number | null; accuracy: number | null; recorded_at: string } | null;
  latest_position: { lat: number; lng: number };
  distance_from_site_meters: number | null;
  outside_geofence: boolean;
  ping_count: number;
  route: RoutePoint[];
}

export interface LiveLocationsResponse {
  active: LiveStaff[];
  generated_at: string;
}

export interface DashboardKpis {
  total_staff: number;
  total_employees: number;
  punched_in_now: number;
  alerts_today: number;
  active_outside_zone: number;
  today_accrued_payroll: number;
  completed_today: number;
  attendance_rate_today: number;
  total_sites: number;
  month_earned: number;
  working_days_in_month: number;
  late_today: number;
  overtime_today: number;
  absent_today: number;
  not_punched_today: number;
  absent_marked: boolean;
  absent_reason: string;
  absent_cutoff: string;
}

export interface AbsentStaff {
  id: number;
  full_name: string;
  employee_code: string | null;
  site_id: number | null;
  site_name: string | null;
}

export interface DashboardLiveStaff {
  attendance_id: number;
  user_id: number;
  full_name: string;
  employee_code: string | null;
  site_id: number | null;
  site_name: string;
  site_latitude: number | null;
  site_longitude: number | null;
  allowed_radius_meters: number | null;
  lat: number;
  lng: number;
  battery: number | null;
  last_ping_at: string;
  distance_from_site_meters: number | null;
  outside_geofence: boolean;
  punch_in_time: string;
}

export interface DashboardSiteSummary {
  id: number;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  assigned_count: number;
  active_count: number;
  punched_today: number;
}

export interface DashboardData {
  generated_at: string;
  today: string;
  month: string;
  kpis: DashboardKpis;
  absent_staff: AbsentStaff[];
  live_staff: DashboardLiveStaff[];
  recent_alerts: GeofenceAlert[];
  recent_activity: AttendanceLog[];
  sites_summary: DashboardSiteSummary[];
  upcoming_holidays: { id: number; name: string; date: string; is_optional: boolean }[];
}

export interface PayrollRow {
  user_id: number;
  full_name: string;
  email: string;
  employee_code: string | null;
  is_active: boolean;
  site_id: number | null;
  site_name: string;
  monthly_base_salary: number;
  standard_shift_hours: number;
  working_days_in_month: number;
  hourly_rate: number;
  days_worked: number;
  shifts_completed: number;
  total_net_hours: number;
  total_break_hours: number;
  avg_hours_per_day: number;
  earned_salary: number;
  active_shift_open: boolean;
  bank_account: string | null;
  bank_ifsc: string | null;
  bank_account_name: string | null;
}

export interface PayrollData {
  month: string;
  month_start: string;
  month_end: string;
  working_days_in_month: number;
  generated_at: string;
  rows: PayrollRow[];
  totals: {
    total_employees: number;
    total_days_worked: number;
    total_net_hours: number;
    total_earned_salary: number;
    total_base_salary: number;
    employees_with_shifts: number;
  };
}

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export interface Project {
  id: number;
  name: string;
  code: string | null;
  description: string | null;
  site_id: number | null;
  site_name?: string | null;
  start_date: string | null;
  end_date: string | null;
  status: ProjectStatus;
  task_count?: number;
  completed_task_count?: number;
  created_at?: string;
  updated_at?: string;
}

export type DailyTaskStatus = 'pending' | 'in_progress' | 'completed';

export interface DailyTask {
  id: number;
  project_id: number | null;
  project_name?: string | null;
  project_code?: string | null;
  assigned_to: number | null;
  employee_name?: string | null;
  employee_code?: string | null;
  title: string;
  description: string | null;
  task_date: string;
  status: DailyTaskStatus;
  self_assigned?: boolean;
  created_by?: number | null;
  created_by_name?: string | null;
  completed_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SubscriptionPlan {
  id: number;
  slug: string;
  name: string;
  price_per_employee_per_month: number;
  max_employees: number;
  features: string[];
}

export type PaymentOrderStatus =
  | 'pending'
  | 'awaiting_reconciliation'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'cancelled'
  | 'manual_review';

export interface PaymentOrder {
  id?: number;
  order_id: string;
  plan_id: number | null;
  amount: number;
  currency: string;
  months: number;
  employee_count: number;
  status: PaymentOrderStatus;
  utr?: string | null;
  method?: string | null;
  paid_at?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface BillingSummary {
  company: {
    id: number;
    name: string;
    email: string;
    plan_id: number | null;
    plan_expires_at: string | null;
    trial_ends_at: string | null;
    created_at?: string;
  } | null;
  plan: SubscriptionPlan | null;
  plans: SubscriptionPlan[];
  employee_count: number;
  orders: PaymentOrder[];
  gateway_configured: boolean;
}

export interface InsightItem {
  id: string;
  level: 'high' | 'medium' | 'info';
  category: string;
  title: string;
  detail: string;
  user_id?: number;
}

export interface InsightsData {
  generated_at: string;
  date: string;
  ai_enabled: boolean;
  ai_summary: string | null;
  insights: InsightItem[];
  stats: Record<string, number>;
}

export interface SimulateResult {
  simulated: boolean;
  mode: string;
  rejected?: boolean;
  status_code?: number;
  response?: Record<string, unknown>;
  ping?: { id: number; lat: number; lng: number; battery: number | null; recorded_at: string };
  distance_meters?: number;
  allowed_radius?: number;
  outside_geofence?: boolean;
}
