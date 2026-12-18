// Salary and working-time calculators.
import { round } from './geo.js';

export interface SalaryBreakdown {
  working_days_in_month: number;
  hourly_rate: number;
  net_working_hours: number;
  daily_earned_salary: number;
  break_hours: number;
  gross_hours: number;
}

/** Weekdays (Mon–Fri) in a calendar month. `month` is 1-12. */
export function getWorkingDaysInMonth(year: number, month: number): number {
  let count = 0;
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCMonth() === month - 1) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return count;
}

export function todayDateString(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function parseMonth(monthStr: string): { year: number; month: number } | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthStr)) return null;
  const [year, month] = monthStr.split('-').map(Number);
  return { year, month };
}

/** hourly_rate = monthly_base_salary / (working_days_in_month * standard_shift_hours) */
export function calculateHourlyRate(monthlyBaseSalary: number, workingDaysInMonth: number, standardShiftHours: number): number {
  const denom = workingDaysInMonth * standardShiftHours;
  if (!Number.isFinite(denom) || denom <= 0) return 0;
  return round(monthlyBaseSalary / denom, 4);
}

/** net_working_hours = (punch_out_time - punch_in_time) - break_hours */
export function calculateNetWorkingHours(punchInTime: Date | string, punchOutTime: Date | string, breakHours = 0): number {
  const start = new Date(punchInTime).getTime();
  const end = new Date(punchOutTime).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  const grossHours = (end - start) / 3600000;
  return round(Math.max(0, grossHours - (Number(breakHours) || 0)), 3);
}

/** daily_earned_salary = net_working_hours * hourly_rate */
export function calculateDailyEarnedSalary(netWorkingHours: number, hourlyRate: number): number {
  return round(Math.max(0, netWorkingHours) * hourlyRate, 2);
}

/** Full punch-out computation for a single shift. */
export function computeSalaryBreakdown(input: {
  monthlyBaseSalary: number;
  standardShiftHours: number;
  punchInTime: Date | string;
  punchOutTime: Date | string;
  breakHours?: number;
}): SalaryBreakdown {
  const start = new Date(input.punchInTime);
  const end = new Date(input.punchOutTime);
  const workingDays = getWorkingDaysInMonth(start.getUTCFullYear(), start.getUTCMonth() + 1);
  const hourlyRate = calculateHourlyRate(input.monthlyBaseSalary, workingDays, input.standardShiftHours);
  const breakHours = round(Number(input.breakHours) || 0, 2);
  const netWorkingHours = calculateNetWorkingHours(start, end, breakHours);
  const dailyEarnedSalary = calculateDailyEarnedSalary(netWorkingHours, hourlyRate);
  return {
    working_days_in_month: workingDays,
    hourly_rate: hourlyRate,
    net_working_hours: netWorkingHours,
    daily_earned_salary: dailyEarnedSalary,
    break_hours: breakHours,
    gross_hours: round(Math.max(0, (end.getTime() - start.getTime()) / 3600000), 3),
  };
}
