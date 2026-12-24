// Salary + working-time calculators (single source of truth for payroll math).
import { round } from './geo.js';

/** Number of working days (Mon–Sat) in a calendar month. `month` is 1-12. */
export function getWorkingDaysInMonth(year, month) {
  let count = 0;
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCMonth() === month - 1) {
    const day = d.getUTCDay();
    if (day !== 0) count += 1; // Sunday off; Saturday is a working day
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return count;
}

/** Parse 'YYYY-MM' -> { year, month } or null when malformed. */
export function parseMonth(monthStr) {
  if (typeof monthStr !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthStr)) return null;
  const [year, month] = monthStr.split('-').map(Number);
  return { year, month };
}

export function monthRange(monthStr) {
  const parsed = parseMonth(monthStr);
  if (!parsed) return null;
  const start = `${monthStr}-01`;
  const end = new Date(Date.UTC(parsed.year, parsed.month, 0)).toISOString().slice(0, 10);
  return { ...parsed, start, end, working_days: getWorkingDaysInMonth(parsed.year, parsed.month) };
}

export function todayDateString(d = new Date()) {
  return new Date(d).toISOString().slice(0, 10);
}

/** hourly_rate = monthly_base_salary / (working_days_in_month * standard_shift_hours) */
export function calculateHourlyRate(monthlyBaseSalary, workingDaysInMonth, standardShiftHours) {
  const salary = Number(monthlyBaseSalary) || 0;
  const days = Number(workingDaysInMonth) || 0;
  const shift = Number(standardShiftHours) || 0;
  const denom = days * shift;
  if (denom <= 0) return 0;
  return round(salary / denom, 4);
}

/** net_working_hours = (punch_out_time - punch_in_time) - break_hours */
export function calculateNetWorkingHours(punchInTime, punchOutTime, breakHours = 0) {
  const start = new Date(punchInTime).getTime();
  const end = new Date(punchOutTime).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  const grossHours = (end - start) / 3600000;
  const net = grossHours - (Number(breakHours) || 0);
  return round(Math.max(0, net), 3);
}

/** daily_earned_salary = net_working_hours * hourly_rate */
export function calculateDailyEarnedSalary(netWorkingHours, hourlyRate) {
  return round(Math.max(0, Number(netWorkingHours) || 0) * (Number(hourlyRate) || 0), 2);
}

/** Full punch-out salary breakdown for one shift. */
export function computeSalaryBreakdown({ monthlyBaseSalary, standardShiftHours, punchInTime, punchOutTime, breakHours = 0 }) {
  const ref = new Date(punchInTime);
  const workingDays = getWorkingDaysInMonth(ref.getUTCFullYear(), ref.getUTCMonth() + 1);
  const hourlyRate = calculateHourlyRate(monthlyBaseSalary, workingDays, standardShiftHours);
  const netWorkingHours = calculateNetWorkingHours(punchInTime, punchOutTime, breakHours);
  const dailyEarnedSalary = calculateDailyEarnedSalary(netWorkingHours, hourlyRate);
  return {
    working_days_in_month: workingDays,
    hourly_rate: hourlyRate,
    net_working_hours: netWorkingHours,
    daily_earned_salary: dailyEarnedSalary,
    break_hours: round(Number(breakHours) || 0, 2),
  };
}
