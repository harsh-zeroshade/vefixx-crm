export interface Module {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  badge: string;
  accent: string;
  sort_order: number;
  metric_label: string;
  metric_value: string;
}

export interface LiveStat {
  id: number;
  label: string;
  value: string;
  delta: string;
  icon: string;
  kind: string;
  sort_order: number;
}

export interface Site {
  id: number;
  name: string;
  code: string;
  city: string;
  x: number;
  y: number;
  radius: number;
  coverage: number;
  checked_in: number;
  required: number;
  status: string;
  last_ping: string;
}

export interface PayrollRun {
  id: number;
  period: string;
  employee_name: string;
  role: string;
  site: string;
  base: number;
  overtime: number;
  overtime_hours: number;
  allowance: number;
  deductions: number;
  net: number;
  status: string;
  paid_at: string | null;
}

export interface ProjectTask {
  id: number;
  project_id: number;
  name: string;
  phase: number;
  start_pct: number;
  width_pct: number;
  status: string;
  assignee: string;
}

export interface Project {
  id: number;
  name: string;
  code: string;
  site: string;
  progress: number;
  status: string;
  start_date: string;
  due_date: string;
  budget: number;
  spent: number;
  lead: string;
  project_tasks?: ProjectTask[];
}

export interface WorkLog {
  id: number;
  project: string;
  task: string;
  employee: string;
  site: string;
  hours: number;
  progress: number;
  status: string;
  logged_date: string;
}

export interface Employee {
  id: number;
  full_name: string;
  role: string;
  employee_code: string;
  site: string;
  shift: string;
  status: string;
  avatar_hue: number;
  joined: string;
  phone: string;
  verified: boolean;
  initials: string;
  emergency_contact: string;
  access_zones: string;
  certifications: string;
}

export interface EventItem {
  id: number;
  title: string;
  kind: string;
  site: string;
  start_time: string;
  end_time: string;
  attendees: number;
  capacity: number;
  owner: string;
  status: string;
}

export interface PipelineStep {
  id: number;
  step: number;
  slug: string;
  title: string;
  kicker: string;
  description: string;
  sample_label: string;
  sample_value: string;
  sample_meta: string;
}

export interface Activity {
  id: number;
  kind: string;
  title: string;
  detail: string;
  site: string;
  amount: number | null;
  created_at: string;
}

export interface Customer {
  id: number;
  name: string;
  sector: string;
  quote: string;
  author: string;
  role: string;
  metric: string;
  sort_order: number;
}

export interface SiteContent {
  id: number;
  slug: string;
  title: string;
  body: string;
}

export interface LandingData {
  modules: Module[];
  stats: LiveStat[];
  pipeline: PipelineStep[];
  customers: Customer[];
  activity: Activity[];
}