import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDailyEarnedSalary,
  calculateHourlyRate,
  calculateNetWorkingHours,
  computeSalaryBreakdown,
  getWorkingDaysInMonth,
} from '../utils/salary.js';

test('getWorkingDaysInMonth: December 2026 has 23 weekdays', () => {
  assert.equal(getWorkingDaysInMonth(2026, 12), 23);
});

test('getWorkingDaysInMonth: November 2026 has 21 weekdays', () => {
  assert.equal(getWorkingDaysInMonth(2026, 11), 21);
});

test('getWorkingDaysInMonth: February 2026 has 20 weekdays', () => {
  assert.equal(getWorkingDaysInMonth(2026, 2), 20);
});

test('calculateHourlyRate: 3400 / (23 * 8) = 18.4783', () => {
  assert.equal(calculateHourlyRate(3400, 23, 8), 18.4783);
});

test('calculateHourlyRate: zero divisor is guarded', () => {
  assert.equal(calculateHourlyRate(3400, 0, 8), 0);
});

test('calculateNetWorkingHours: 08:00 → 16:30 with 0.5 h break = 8.0 h', () => {
  assert.equal(calculateNetWorkingHours('2026-12-14T08:00:00Z', '2026-12-14T16:30:00Z', 0.5), 8);
});

test('calculateNetWorkingHours: never returns a negative value', () => {
  assert.equal(calculateNetWorkingHours('2026-12-14T08:00:00Z', '2026-12-14T08:10:00Z', 1), 0);
});

test('calculateDailyEarnedSalary: 8 h × 18.4783 = 147.83', () => {
  assert.equal(calculateDailyEarnedSalary(8, 18.4783), 147.83);
});

test('computeSalaryBreakdown: full shift matches the business formula', () => {
  const result = computeSalaryBreakdown({
    monthlyBaseSalary: 3400,
    standardShiftHours: 8,
    punchInTime: '2026-12-14T07:50:00Z',
    punchOutTime: '2026-12-14T16:20:00Z',
    breakHours: 0.5,
  });
  assert.equal(result.working_days_in_month, 23);
  assert.equal(result.hourly_rate, 18.4783);
  assert.equal(result.gross_hours, 8.5);
  assert.equal(result.net_working_hours, 8);
  assert.equal(result.daily_earned_salary, 147.83);
});

test('computeSalaryBreakdown: 3050 salary, 7.45 h net → 123.49', () => {
  const result = computeSalaryBreakdown({
    monthlyBaseSalary: 3050,
    standardShiftHours: 8,
    punchInTime: '2026-12-14T08:21:00Z',
    punchOutTime: '2026-12-14T16:33:00Z',
    breakHours: 0.75,
  });
  assert.equal(result.hourly_rate, 16.5761);
  assert.equal(result.net_working_hours, 7.45);
  assert.equal(result.daily_earned_salary, 123.49);
});
