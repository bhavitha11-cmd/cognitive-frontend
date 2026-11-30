export interface SchedulerConfig {
  weekendDays?: string;
  weeklyOffRules?: Record<string, number[]> | null;
  workingHoursPerDay?: number;
}

const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

const parseLocalDate = (dateStr: string): Date | null => {
  if (!dateStr) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const dt = new Date(year, month, day);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(dateStr);
  return isNaN(dt.getTime()) ? null : dt;
};

const getWeekendSet = (config?: SchedulerConfig): Set<string> => {
  if (config?.weekendDays) {
    return new Set(
      config.weekendDays
        .split(',')
        .map((d) => d.trim().toUpperCase())
        .filter(Boolean)
    );
  }
  return new Set(['SAT', 'SUN']);
};

const getDailyHours = (config?: SchedulerConfig): number => {
  const hours = Number(config?.workingHoursPerDay);
  return hours > 0 ? hours : 8.0;
};

const isOffDay = (
  date: Date,
  holidaysSet: Set<string>,
  weekendSet: Set<string>,
  weeklyOffRules?: Record<string, number[]> | null
): boolean => {
  const dayName = DAY_NAMES[date.getDay()];
  if (weekendSet.has(dayName)) {
    return true;
  }
  if (weeklyOffRules && weeklyOffRules[dayName]) {
    const ordinal = Math.floor((date.getDate() - 1) / 7) + 1;
    if (weeklyOffRules[dayName].includes(ordinal)) {
      return true;
    }
  }
  return holidaysSet.has(formatDateString(date));
};

export const isWeekend = (date: Date): boolean => {
  const day = date.getDay();
  return day === 0 || day === 6; // 0 = Sunday, 6 = Saturday
};

export const formatDateString = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const calculateWorkingHours = (
  startDateStr: string,
  endDateStr: string,
  holidays: string[],
  config?: SchedulerConfig
): number => {
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);
  if (!start || !end || start > end) {
    return 0;
  }

  const holidaysSet = new Set(holidays);
  const weekendSet = getWeekendSet(config);
  const dailyHours = getDailyHours(config);
  let totalHours = 0;
  const current = new Date(start);

  while (current <= end) {
    if (!isOffDay(current, holidaysSet, weekendSet, config?.weeklyOffRules)) {
      totalHours += dailyHours;
    }
    current.setDate(current.getDate() + 1);
  }

  return Math.round(totalHours * 100) / 100;
};

export const calculateEndDate = (
  startDateStr: string,
  estimatedHours: number,
  holidays: string[],
  config?: SchedulerConfig
): string => {
  if (!startDateStr) return '';
  const start = parseLocalDate(startDateStr);
  const hours = Number(estimatedHours);
  if (!start || !(hours > 0)) {
    return startDateStr;
  }

  const holidaysSet = new Set(holidays);
  const weekendSet = getWeekendSet(config);
  const dailyHours = getDailyHours(config);
  let remainingHours = hours;
  const current = new Date(start);
  let lastWorkingDay = new Date(start);

  while (remainingHours > 0) {
    if (isOffDay(current, holidaysSet, weekendSet, config?.weeklyOffRules)) {
      current.setDate(current.getDate() + 1);
      continue;
    }

    lastWorkingDay = new Date(current);
    if (remainingHours <= dailyHours) {
      remainingHours = 0;
    } else {
      remainingHours -= dailyHours;
      current.setDate(current.getDate() + 1);
    }
  }

  return formatDateString(lastWorkingDay);
};
