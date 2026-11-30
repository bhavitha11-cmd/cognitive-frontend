import { describe, it, expect } from 'vitest';
import { calculateWorkingHours, calculateEndDate } from './projectScheduler';

describe('projectScheduler', () => {
  it('computes full 8h working days without shrinking capacity based on current time', () => {
    // 2026-11-28 (Sat) and 2026-11-29 (Sun) are skipped -> 75 weekdays from 2026-11-30 to 2027-03-12
    const endDate = calculateEndDate('2026-11-28', 600, []);
    expect(endDate).toBe('2027-03-12');
    expect(calculateWorkingHours('2026-11-28', endDate, [])).toBe(600);
  });

  it('matches backend CalendarSettings weekendDays and weeklyOffRules', () => {
    const config = {
      weekendDays: 'SUN',
      weeklyOffRules: { SAT: [2, 4] },
      workingHoursPerDay: 8,
    };
    // 2026-11-28 is 4th Saturday (off), 2026-11-29 is Sunday (off).
    // 2026-11-30..2026-12-05: Mon-Sat (1st Sat = working) = 6 working days = 48h.
    expect(calculateWorkingHours('2026-11-28', '2026-12-05', [], config)).toBe(48);
    expect(calculateEndDate('2026-11-28', 48, [], config)).toBe('2026-12-05');
  });

  it('skips holidays in both calculateWorkingHours and calculateEndDate', () => {
    const endDate = calculateEndDate('2026-11-30', 16, ['2026-12-01']);
    expect(endDate).toBe('2026-12-02');
    expect(calculateWorkingHours('2026-11-30', '2026-12-02', ['2026-12-01'])).toBe(16);
  });

  it('rounds fractional workingHoursPerDay cleanly', () => {
    const config = { weekendDays: 'SAT,SUN', workingHoursPerDay: 7.5 };
    expect(calculateWorkingHours('2026-11-30', '2026-12-02', [], config)).toBe(22.5);
  });
});
