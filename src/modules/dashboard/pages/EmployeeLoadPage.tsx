import React, { useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import PersonIcon from '@mui/icons-material/Person';
import RefreshIcon from '@mui/icons-material/Refresh';
import TodayIcon from '@mui/icons-material/Today';
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import {
  useGetEmployeeLoadChart,
  type EmployeeLoadRow,
  type LoadTask,
} from '../../planning/services/planningService';

// ─── Types & Constants ───────────────────────────────────────────────────────

type ViewMode = 'day' | 'week' | 'month';

interface TimelineBucket {
  key: string;
  startDate: Date;
  endDate: Date;
  startIso: string;
  endIso: string;
  topGroupLabel: string;
  primaryLabel: string;
  secondaryLabel: string;
  days: Date[];
  width: number;
  isCurrent: boolean;
  isOffDay: boolean;
}

const LEFT_PANEL_WIDTH = 370;
const TOP_HEADER_HEIGHT = 30;
const SUB_HEADER_HEIGHT = 44;
const EMP_ROW_HEIGHT = 66;
const TASK_ROW_HEIGHT = 50;

const BUCKET_WIDTH: Record<ViewMode, number> = {
  day: 78,
  week: 120,
  month: 148,
};

const RANGE_OPTIONS = [
  { label: '2W', days: 13 },
  { label: '1M', days: 29 },
  { label: '3M', days: 89 },
  { label: '6M', days: 179 },
];

const STATUS_STYLES: Record<
  string,
  { bg: string; text: string; dot: string; label: string }
> = {
  AVAILABLE: { bg: '#f0fdf4', text: '#166534', dot: '#16a34a', label: 'Available' },
  UNDERLOADED: { bg: '#f8fafc', text: '#475569', dot: '#64748b', label: 'Light Load' },
  OPTIMAL: { bg: '#eff6ff', text: '#1e40af', dot: '#2563eb', label: 'On Track' },
  OVERLOADED: { bg: '#fff7ed', text: '#9a3412', dot: '#ea580c', label: 'Overloaded' },
};

const TASK_STATUS_STYLE: Record<
  string,
  { color: string; bg: string; label: string }
> = {
  NOT_STARTED: { color: '#475569', bg: '#f1f5f9', label: 'Not Started' },
  IN_PROGRESS: { color: '#1d4ed8', bg: '#dbeafe', label: 'In Progress' },
  COMPLETED: { color: '#15803d', bg: '#dcfce7', label: 'Completed' },
  ON_HOLD: { color: '#b45309', bg: '#fef3c7', label: 'On Hold' },
  CANCELLED: { color: '#64748b', bg: '#f1f5f9', label: 'Cancelled' },
};

// ─── Timezone-safe Date Helpers ──────────────────────────────────────────────

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, n: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + n);
  return copy;
}

function diffDays(a: Date, b: Date): number {
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

function fmtShort(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });
}

function fmtFull(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getISOWeekNumber(d: Date): number {
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function buildDays(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  let cur = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (cur <= to) {
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}

function buildTimelineBuckets(
  days: Date[],
  viewMode: ViewMode,
  todayIso: string,
  offDaysSet: Set<string>,
): TimelineBucket[] {
  const width = BUCKET_WIDTH[viewMode];

  if (viewMode === 'day') {
    return days.map((d) => {
      const iso = toISODate(d);
      return {
        key: iso,
        startDate: d,
        endDate: d,
        startIso: iso,
        endIso: iso,
        topGroupLabel: d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
        primaryLabel: String(d.getDate()).padStart(2, '0'),
        secondaryLabel: d.toLocaleDateString('en-GB', { weekday: 'short' }),
        days: [d],
        width,
        isCurrent: iso === todayIso,
        isOffDay: offDaysSet.has(iso),
      };
    });
  }

  if (viewMode === 'week') {
    const groups: TimelineBucket[] = [];
    let currentDays: Date[] = [];

    const flushWeek = () => {
      if (currentDays.length === 0) return;
      const first = currentDays[0];
      const last = currentDays[currentDays.length - 1];
      const firstIso = toISODate(first);
      const lastIso = toISODate(last);
      const wk = getISOWeekNumber(first);
      groups.push({
        key: `W-${firstIso}`,
        startDate: first,
        endDate: last,
        startIso: firstIso,
        endIso: lastIso,
        topGroupLabel: first.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }),
        primaryLabel: `W${wk}`,
        secondaryLabel:
          first.getMonth() === last.getMonth()
            ? `${String(first.getDate()).padStart(2, '0')}–${String(last.getDate()).padStart(2, '0')} ${first.toLocaleDateString('en-GB', { month: 'short' })}`
            : `${fmtShort(firstIso)}–${fmtShort(lastIso)}`,
        days: currentDays,
        width,
        isCurrent: currentDays.some((d) => toISODate(d) === todayIso),
        isOffDay: currentDays.every((d) => offDaysSet.has(toISODate(d))),
      });
      currentDays = [];
    };

    for (const d of days) {
      // Start a new week bucket on Monday (getDay() === 1)
      if (d.getDay() === 1 && currentDays.length > 0) {
        flushWeek();
      }
      currentDays.push(d);
    }
    flushWeek();
    return groups;
  }

  // Month view
  const monthGroups: TimelineBucket[] = [];
  let curMonthKey = '';
  let monthDays: Date[] = [];

  const flushMonth = () => {
    if (monthDays.length === 0) return;
    const first = monthDays[0];
    const last = monthDays[monthDays.length - 1];
    const firstIso = toISODate(first);
    const lastIso = toISODate(last);
    monthGroups.push({
      key: `${first.getFullYear()}-${first.getMonth() + 1}`,
      startDate: first,
      endDate: last,
      startIso: firstIso,
      endIso: lastIso,
      topGroupLabel: String(first.getFullYear()),
      primaryLabel: first.toLocaleDateString('en-GB', { month: 'short' }),
      secondaryLabel: `${String(first.getDate()).padStart(2, '0')}–${String(last.getDate()).padStart(2, '0')}`,
      days: monthDays,
      width,
      isCurrent: monthDays.some((d) => toISODate(d) === todayIso),
      isOffDay: monthDays.every((d) => offDaysSet.has(toISODate(d))),
    });
    monthDays = [];
  };

  for (const d of days) {
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (key !== curMonthKey && monthDays.length > 0) {
      flushMonth();
    }
    curMonthKey = key;
    monthDays.push(d);
  }
  flushMonth();
  return monthGroups;
}

function buildTopHeaders(buckets: TimelineBucket[]): { label: string; width: number }[] {
  const result: { label: string; width: number }[] = [];
  for (const b of buckets) {
    const last = result[result.length - 1];
    if (last && last.label === b.topGroupLabel) {
      last.width += b.width;
    } else {
      result.push({ label: b.topGroupLabel, width: b.width });
    }
  }
  return result;
}

function enrichRowWithFallback(
  rawRow: EmployeeLoadRow,
  days: Date[],
  offDaysSet: Set<string>,
): EmployeeLoadRow {
  const hasBackendDaily =
    rawRow.periodCapacityHours > 0 || Object.keys(rawRow.dailyLoads).length > 0;
  if (hasBackendDaily) {
    return rawRow;
  }

  const dailyCap = rawRow.dailyCapacityHours || 8;
  const fromIso = days.length > 0 ? toISODate(days[0]) : '';
  const toIso = days.length > 0 ? toISODate(days[days.length - 1]) : '';
  const dailyLoads: Record<string, { hours: number; taskCount: number }> = {};

  for (const task of rawRow.tasks) {
    if (task.status === 'COMPLETED' || task.status === 'CANCELLED') continue;
    if (!task.startDate || !task.endDate) continue;

    const startD = parseISODate(task.startDate);
    const endD = parseISODate(task.endDate);
    const spanDays = buildDays(startD, endD);
    const workDays = spanDays.filter((d) => !offDaysSet.has(toISODate(d)));
    const targetDays = workDays.length > 0 ? workDays : spanDays;
    if (targetDays.length === 0) continue;

    const perDay = task.assignedHours / targetDays.length;
    for (const d of targetDays) {
      const iso = toISODate(d);
      if (iso < fromIso || iso > toIso) continue;
      if (!dailyLoads[iso]) dailyLoads[iso] = { hours: 0, taskCount: 0 };
      dailyLoads[iso].hours += perDay;
      dailyLoads[iso].taskCount += 1;
    }
  }

  let periodCapacity = 0;
  for (const d of days) {
    const iso = toISODate(d);
    if (!offDaysSet.has(iso)) {
      periodCapacity += Math.max(0, dailyCap - (rawRow.leaveDates[iso] ?? 0));
    }
  }

  let periodAssigned = 0;
  let peakDaily = 0;
  let hasOverload = false;
  for (const [iso, pt] of Object.entries(dailyLoads)) {
    pt.hours = Math.round(pt.hours * 100) / 100;
    periodAssigned += pt.hours;
    if (pt.hours > peakDaily) peakDaily = pt.hours;
    const capForDay = offDaysSet.has(iso)
      ? 0
      : Math.max(0, dailyCap - (rawRow.leaveDates[iso] ?? 0));
    if (pt.hours > capForDay + 0.25) hasOverload = true;
  }

  periodAssigned = Math.round(periodAssigned * 100) / 100;
  periodCapacity = Math.round(periodCapacity * 100) / 100;
  const utilizationPct =
    periodCapacity > 0
      ? Math.round((periodAssigned / periodCapacity) * 1000) / 10
      : periodAssigned > 0
        ? 100
        : 0;

  let loadStatus = rawRow.loadStatus;
  if (rawRow.activeTaskCount === 0 && periodAssigned === 0) {
    loadStatus = 'AVAILABLE';
  } else if (hasOverload || utilizationPct > 100) {
    loadStatus = 'OVERLOADED';
  } else if (utilizationPct >= 60 || peakDaily >= dailyCap * 0.75) {
    loadStatus = 'OPTIMAL';
  } else {
    loadStatus = 'UNDERLOADED';
  }

  return {
    ...rawRow,
    dailyLoads,
    periodAssignedHours: periodAssigned || rawRow.totalAssignedHours,
    periodCapacityHours: periodCapacity,
    utilizationPct,
    peakDailyHours: Math.round(peakDaily * 100) / 100,
    loadStatus,
  };
}

function getBucketCellMetrics(
  row: EmployeeLoadRow,
  bucket: TimelineBucket,
  offDaysSet: Set<string>,
) {
  let hours = 0;
  let capacity = 0;
  let leaveHours = 0;
  let hasOverloadedDay = false;
  let maxDayTaskCount = 0;

  for (const d of bucket.days) {
    const iso = toISODate(d);
    const isOff = offDaysSet.has(iso);
    const leaveHrs = row.leaveDates[iso] ?? 0;
    const dayCap = isOff ? 0 : Math.max(0, row.dailyCapacityHours - leaveHrs);
    const point = row.dailyLoads[iso];
    const dayHours = point?.hours ?? 0;
    const dayTasks = point?.taskCount ?? 0;

    hours += dayHours;
    capacity += dayCap;
    leaveHours += leaveHrs;
    if (dayTasks > maxDayTaskCount) maxDayTaskCount = dayTasks;
    if (dayHours > dayCap + 0.25) {
      hasOverloadedDay = true;
    }
  }

  // Count distinct active tasks overlapping this bucket
  const activeTaskCount = row.tasks.filter((t) => {
    if (t.status === 'COMPLETED' || t.status === 'CANCELLED') return false;
    if (!t.startDate || !t.endDate) return false;
    return t.endDate >= bucket.startIso && t.startDate <= bucket.endIso;
  }).length;

  const pct =
    capacity > 0
      ? Math.round((hours / capacity) * 100)
      : hours > 0
        ? 100
        : 0;

  return {
    hours: Math.round(hours * 10) / 10,
    capacity: Math.round(capacity * 10) / 10,
    leaveHours: Math.round(leaveHours * 10) / 10,
    taskCount: Math.max(activeTaskCount, maxDayTaskCount),
    pct,
    hasOverloadedDay,
  };
}

function getTaskBarGeometry(
  task: LoadTask,
  buckets: TimelineBucket[],
  viewMode: ViewMode,
): { left: number; width: number } | null {
  if (!task.startDate || !task.endDate || buckets.length === 0) return null;

  const chartStartIso = buckets[0].startIso;
  const chartEndIso = buckets[buckets.length - 1].endIso;
  if (task.endDate < chartStartIso || task.startDate > chartEndIso) return null;

  const clampedStartIso = task.startDate < chartStartIso ? chartStartIso : task.startDate;
  const clampedEndIso = task.endDate > chartEndIso ? chartEndIso : task.endDate;

  let startPx = -1;
  let endPx = -1;
  let offset = 0;

  for (const b of buckets) {
    if (startPx < 0 && clampedStartIso <= b.endIso) {
      if (viewMode === 'day') {
        startPx = offset;
      } else {
        const totalDays = Math.max(1, b.days.length);
        const dayOffset = Math.max(0, diffDays(b.startDate, parseISODate(clampedStartIso)));
        startPx = offset + (dayOffset / totalDays) * b.width;
      }
    }

    if (clampedEndIso >= b.startIso && clampedEndIso <= b.endIso) {
      if (viewMode === 'day') {
        endPx = offset + b.width;
      } else {
        const totalDays = Math.max(1, b.days.length);
        const dayOffset = Math.min(
          totalDays - 1,
          Math.max(0, diffDays(b.startDate, parseISODate(clampedEndIso))),
        );
        endPx = offset + ((dayOffset + 1) / totalDays) * b.width;
      }
      break;
    }

    offset += b.width;
  }

  if (startPx < 0) return null;
  if (endPx < 0) {
    endPx = buckets.reduce((sum, b) => sum + b.width, 0);
  }

  return {
    left: startPx + 2,
    width: Math.max(endPx - startPx - 4, 8),
  };
}

function getHeatColors(hours: number, capacity: number, hasOverload: boolean, isOff: boolean, leaveHours: number) {
  if (hours <= 0) {
    if (leaveHours > 0) {
      return { bg: '#fef9c3', border: '#fde047', text: '#854d0e', bar: '#eab308' };
    }
    if (isOff) {
      return { bg: '#f8fafc', border: 'transparent', text: '#cbd5e1', bar: '#cbd5e1' };
    }
    return { bg: '#ffffff', border: 'transparent', text: '#94a3b8', bar: '#e2e8f0' };
  }
  const pct = capacity > 0 ? (hours / capacity) * 100 : 120;
  if (hasOverload || pct > 100) {
    return { bg: '#fff7ed', border: '#fdba74', text: '#c2410c', bar: '#ea580c' };
  }
  if (pct >= 75) {
    return { bg: '#eff6ff', border: '#93c5fd', text: '#1d4ed8', bar: '#2563eb' };
  }
  return { bg: '#f0fdf4', border: '#bbf7d0', text: '#15803d', bar: '#16a34a' };
}

// ─── Sub-components ──────────────────────────────────────────────────────────

const StatusBadge: React.FC<{ status: EmployeeLoadRow['loadStatus'] }> = ({ status }) => {
  const s = STATUS_STYLES[status] ?? STATUS_STYLES.UNDERLOADED;
  return (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        px: '8px',
        py: '2px',
        borderRadius: '20px',
        bgcolor: s.bg,
        border: `1px solid ${s.dot}33`,
        flexShrink: 0,
      }}
    >
      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: s.dot }} />
      <Typography sx={{ fontSize: 10.5, fontWeight: 600, color: s.text, lineHeight: 1.2 }}>
        {s.label}
      </Typography>
    </Box>
  );
};

interface TaskGanttLaneProps {
  task: LoadTask;
  buckets: TimelineBucket[];
  viewMode: ViewMode;
  offDaysSet: Set<string>;
}

const TaskGanttLane: React.FC<TaskGanttLaneProps> = ({
  task,
  buckets,
  viewMode,
}) => {
  const geom = getTaskBarGeometry(task, buckets, viewMode);
  const st = TASK_STATUS_STYLE[task.status] ?? TASK_STATUS_STYLE.NOT_STARTED;
  const progressPct = Math.round(Math.min(100, (task.progress ?? 0) * 100));

  return (
    <Box
      sx={{
        position: 'relative',
        height: TASK_ROW_HEIGHT,
        borderBottom: '1px solid #f1f5f9',
        bgcolor: '#fafbfc',
        display: 'flex',
      }}
    >
      {/* Background bucket grid */}
      {buckets.map((b) => (
        <Box
          key={b.key}
          sx={{
            width: b.width,
            height: '100%',
            flexShrink: 0,
            borderRight: '1px solid #f1f5f9',
            bgcolor: b.isOffDay ? '#f1f5f988' : b.isCurrent ? '#eff6ff44' : 'transparent',
          }}
        />
      ))}

      {/* Task Gantt Bar */}
      {geom ? (
        <Tooltip
          arrow
          placement="top"
          title={
            <Box sx={{ p: 0.5 }}>
              <Typography sx={{ fontWeight: 700, fontSize: 12 }}>
                {task.taskCode} — {task.taskTitle}
              </Typography>
              <Typography sx={{ fontSize: 11, opacity: 0.9 }}>
                {task.partNumber ? `${task.partNumber} · ` : ''}
                {task.projectName}
              </Typography>
              <Typography sx={{ fontSize: 11, opacity: 0.9, mt: 0.25 }}>
                Schedule: {fmtFull(task.startDate!)} → {fmtFull(task.endDate!)}
                {task.workingDays > 0 ? ` (${task.workingDays} working days)` : ''}
              </Typography>
              <Typography sx={{ fontSize: 11, opacity: 0.9 }}>
                Load: {task.assignedHours}h assigned
                {task.dailyHours > 0 ? ` (~${task.dailyHours}h/day)` : ''} · {progressPct}% done
              </Typography>
              <Typography sx={{ fontSize: 11, opacity: 0.9 }}>
                Status: {st.label}
              </Typography>
            </Box>
          }
        >
          <Box
            sx={{
              position: 'absolute',
              top: '50%',
              transform: 'translateY(-50%)',
              left: geom.left,
              width: geom.width,
              height: 26,
              borderRadius: '6px',
              bgcolor: st.bg,
              border: `1.5px solid ${st.color}55`,
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              px: 1,
              zIndex: 3,
              boxShadow: '0 1px 2px rgba(15,23,42,0.05)',
            }}
          >
            {/* Progress fill */}
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                height: '100%',
                width: `${progressPct}%`,
                bgcolor: `${st.color}24`,
                pointerEvents: 'none',
              }}
            />
            {geom.width > 42 && (
              <Typography
                sx={{
                  position: 'relative',
                  zIndex: 1,
                  fontSize: 10,
                  fontWeight: 700,
                  color: st.color,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {geom.width > 170
                  ? `${task.taskCode} · ${task.assignedHours}h (${fmtShort(task.startDate!)} → ${fmtShort(task.endDate!)})`
                  : geom.width > 95
                    ? `${task.taskCode} · ${task.assignedHours}h`
                    : task.taskCode}
              </Typography>
            )}
          </Box>
        </Tooltip>
      ) : (
        <Box
          sx={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
          }}
        >
          <Typography sx={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>
            {!task.startDate || !task.endDate
              ? 'No start / end dates scheduled'
              : `Outside visible range (${fmtShort(task.startDate)} → ${fmtShort(task.endDate)})`}
          </Typography>
        </Box>
      )}
    </Box>
  );
};

// ─── Employee Detail Drawer ──────────────────────────────────────────────────

interface EmployeeDrawerProps {
  row: EmployeeLoadRow | null;
  onClose: () => void;
}

const EmployeeDetailDrawer: React.FC<EmployeeDrawerProps> = ({ row, onClose }) => {
  return (
    <Drawer
      anchor="right"
      open={Boolean(row)}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: '100%', sm: 680 }, p: 3 } }}
    >
      {row && (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          {/* Header */}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Avatar
                src={row.profilePhotoUrl ?? undefined}
                sx={{ width: 42, height: 42, bgcolor: '#e2e8f0', color: '#334155' }}
              >
                <PersonIcon />
              </Avatar>
              <Box>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="h6" sx={{ fontWeight: 700, color: '#0f172a' }}>
                    {row.displayName}
                  </Typography>
                  <StatusBadge status={row.loadStatus} />
                </Stack>
                <Typography variant="body2" sx={{ color: '#64748b' }}>
                  {row.employeeCode}
                  {row.designation ? ` · ${row.designation}` : ''}
                  {row.department ? ` · ${row.department}` : ''}
                </Typography>
              </Box>
            </Box>
            <IconButton onClick={onClose} size="small">
              <CloseIcon />
            </IconButton>
          </Box>

          {/* Metrics Row */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 1.5,
              mb: 2.5,
            }}
          >
            {[
              { label: 'Active Tasks', value: String(row.activeTaskCount), sub: `${row.tasks.length} total in view` },
              {
                label: 'Period Load',
                value: `${row.periodAssignedHours}h`,
                sub: `of ${row.periodCapacityHours}h capacity`,
              },
              {
                label: 'Utilization',
                value: `${row.utilizationPct}%`,
                sub: `Peak ${row.peakDailyHours}h / ${row.dailyCapacityHours}h day`,
              },
              {
                label: 'Loaded Until',
                value: row.loadedUntil ? fmtShort(row.loadedUntil) : 'Free',
                sub: row.loadedUntil ? fmtFull(row.loadedUntil) : 'No active end date',
              },
            ].map((m) => (
              <Paper key={m.label} variant="outlined" sx={{ p: 1.5, borderRadius: '8px' }}>
                <Typography sx={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
                  {m.label}
                </Typography>
                <Typography sx={{ fontSize: 18, fontWeight: 700, color: '#0f172a', mt: 0.25 }}>
                  {m.value}
                </Typography>
                <Typography sx={{ fontSize: 10.5, color: '#94a3b8' }}>{m.sub}</Typography>
              </Paper>
            ))}
          </Box>

          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: '#1e293b' }}>
            Assigned Tasks & Schedule ({row.tasks.length})
          </Typography>

          <TableContainer component={Paper} variant="outlined" sx={{ flex: 1, borderRadius: '8px' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5 }}>Task</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5 }}>Part / Project</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5 }}>Start Date</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5 }}>End Date</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5 }} align="right">
                    Load
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: 11.5 }}>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {row.tasks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: '#94a3b8' }}>
                      No tasks assigned in this period.
                    </TableCell>
                  </TableRow>
                ) : (
                  row.tasks.map((t) => {
                    const st = TASK_STATUS_STYLE[t.status] ?? TASK_STATUS_STYLE.NOT_STARTED;
                    return (
                      <TableRow key={t.taskId} hover>
                        <TableCell>
                          <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#1e293b' }}>
                            {t.taskCode}
                          </Typography>
                          <Typography sx={{ fontSize: 11.5, color: '#475569' }}>
                            {t.taskTitle}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography sx={{ fontSize: 11.5, fontWeight: 600, color: '#334155' }}>
                            {t.partNumber || t.projectName}
                          </Typography>
                          {t.partName && (
                            <Typography sx={{ fontSize: 10.5, color: '#94a3b8' }}>
                              {t.partName}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                          {t.startDate ? fmtFull(t.startDate) : '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                          {t.endDate ? fmtFull(t.endDate) : '—'}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                            {t.assignedHours}h
                          </Typography>
                          {t.dailyHours > 0 && (
                            <Typography sx={{ fontSize: 10.5, color: '#64748b' }}>
                              {t.dailyHours}h/day ({t.workingDays}d)
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={st.label}
                            sx={{
                              height: 20,
                              fontSize: 10.5,
                              fontWeight: 600,
                              bgcolor: st.bg,
                              color: st.color,
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
    </Drawer>
  );
};

// ─── Main Page ───────────────────────────────────────────────────────────────

const EmployeeLoadPage: React.FC = () => {
  const todayIso = toISODate(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [rangeDays, setRangeDays] = useState<number>(29);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [drawerRow, setDrawerRow] = useState<EmployeeLoadRow | null>(null);

  const fromDate = anchorDate;
  const toDate = useMemo(
    () => toISODate(addDays(parseISODate(anchorDate), rangeDays)),
    [anchorDate, rangeDays],
  );

  const { data, isLoading, isError, refetch } = useGetEmployeeLoadChart({
    fromDate,
    toDate,
  });

  const rawRows = data?.rows ?? [];

  const chartFromDate = useMemo(() => parseISODate(fromDate), [fromDate]);
  const chartToDate = useMemo(() => parseISODate(toDate), [toDate]);
  const days = useMemo(() => buildDays(chartFromDate, chartToDate), [chartFromDate, chartToDate]);

  const offDaysSet = useMemo(() => {
    if (data?.offDays && data.offDays.length > 0) {
      return new Set(data.offDays);
    }
    // Fallback to Sunday off-days if backend hasn't been restarted with off_days support yet
    return new Set(days.filter((d) => d.getDay() === 0).map(toISODate));
  }, [data?.offDays, days]);

  const rows = useMemo(
    () => rawRows.map((r) => enrichRowWithFallback(r, days, offDaysSet)),
    [rawRows, days, offDaysSet],
  );

  const departments = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    return Array.from(set).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== 'ALL' && r.loadStatus !== statusFilter) return false;
      if (departmentFilter !== 'ALL' && r.department !== departmentFilter) return false;
      if (!q) return true;
      const matchesEmp =
        r.displayName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        (r.designation ?? '').toLowerCase().includes(q) ||
        (r.department ?? '').toLowerCase().includes(q);
      const matchesTask = r.tasks.some(
        (t) =>
          t.taskCode.toLowerCase().includes(q) ||
          t.taskTitle.toLowerCase().includes(q) ||
          t.projectName.toLowerCase().includes(q) ||
          (t.partNumber ?? '').toLowerCase().includes(q),
      );
      return matchesEmp || matchesTask;
    });
  }, [rows, search, statusFilter, departmentFilter]);

  const buckets = useMemo(
    () => buildTimelineBuckets(days, viewMode, todayIso, offDaysSet),
    [days, viewMode, todayIso, offDaysSet],
  );
  const topHeaders = useMemo(() => buildTopHeaders(buckets), [buckets]);
  const timelineWidth = useMemo(
    () => buckets.reduce((sum, b) => sum + b.width, 0),
    [buckets],
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allExpanded =
    filteredRows.length > 0 &&
    filteredRows.every((r) => expandedIds.has(r.employeeId));

  const handleExpandToggleAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filteredRows.map((r) => r.employeeId)));
    }
  };

  const handleStepWindow = (direction: -1 | 1) => {
    const stepDays = viewMode === 'day' ? 7 : viewMode === 'week' ? 28 : 30;
    setAnchorDate(toISODate(addDays(parseISODate(anchorDate), direction * stepDays)));
  };

  const handleViewModeChange = (nextMode: ViewMode) => {
    setViewMode(nextMode);
    if (nextMode === 'month' && rangeDays < 89) {
      setRangeDays(89);
    }
  };

  const stats = useMemo(
    () => ({
      total: filteredRows.length,
      available: filteredRows.filter((r) => r.loadStatus === 'AVAILABLE').length,
      optimal: filteredRows.filter((r) => r.loadStatus === 'OPTIMAL').length,
      overloaded: filteredRows.filter((r) => r.loadStatus === 'OVERLOADED').length,
      totalTasks: filteredRows.reduce((acc, r) => acc + r.activeTaskCount, 0),
      totalHours: Math.round(
        filteredRows.reduce((acc, r) => acc + r.periodAssignedHours, 0) * 10,
      ) / 10,
    }),
    [filteredRows],
  );

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: '100%' }}>
      {/* ── Header & Controls ─────────────────────────────────────────────── */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          mb: 2.5,
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, color: '#0f172a' }}>
            Employee Load &amp; Capacity Chart
          </Typography>
          <Typography variant="body2" sx={{ color: '#64748b', mt: 0.25 }}>
            Day-by-day, weekly, and monthly workload vs. {data?.dailyCapacityHours ?? 8}h/day
            capacity · expand any employee to see individual task start/end timelines
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          {/* Granularity Switcher: Day / Week / Month */}
          <ToggleButtonGroup
            exclusive
            size="small"
            value={viewMode}
            onChange={(_e, v) => {
              if (v) handleViewModeChange(v);
            }}
            sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}
          >
            {(
              [
                { value: 'day', label: 'Day' },
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
              ] as const
            ).map((opt) => (
              <ToggleButton
                key={opt.value}
                value={opt.value}
                sx={{
                  fontSize: 12,
                  fontWeight: 600,
                  px: 1.75,
                  py: 0.5,
                  border: 'none',
                  textTransform: 'none',
                  color: '#64748b',
                  '&.Mui-selected': {
                    bgcolor: '#206bc4',
                    color: '#fff',
                    '&:hover': { bgcolor: '#1a5aa8' },
                  },
                }}
              >
                {opt.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          {/* Range Presets */}
          <ToggleButtonGroup
            exclusive
            size="small"
            value={rangeDays}
            onChange={(_e, v) => {
              if (v !== null) setRangeDays(v);
            }}
            sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}
          >
            {RANGE_OPTIONS.map((o) => (
              <ToggleButton
                key={o.days}
                value={o.days}
                sx={{
                  fontSize: 12,
                  fontWeight: 600,
                  px: 1.5,
                  py: 0.5,
                  border: 'none',
                  color: '#64748b',
                  '&.Mui-selected': {
                    bgcolor: '#1e293b',
                    color: '#fff',
                    '&:hover': { bgcolor: '#334155' },
                  },
                }}
              >
                {o.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          {/* Date Navigation */}
          <Paper
            variant="outlined"
            sx={{
              display: 'flex',
              alignItems: 'center',
              borderRadius: '8px',
              bgcolor: '#fff',
            }}
          >
            <Tooltip title="Previous period">
              <IconButton size="small" onClick={() => handleStepWindow(-1)}>
                <ChevronLeftIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Button
              size="small"
              startIcon={<TodayIcon sx={{ fontSize: 14 }} />}
              onClick={() => setAnchorDate(todayIso)}
              sx={{ textTransform: 'none', fontSize: 12, fontWeight: 600, px: 1 }}
            >
              Today
            </Button>
            <Tooltip title="Next period">
              <IconButton size="small" onClick={() => handleStepWindow(1)}>
                <ChevronRightIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Paper>

          <Tooltip title="Refresh">
            <IconButton
              size="small"
              onClick={() => refetch()}
              sx={{
                bgcolor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
              }}
            >
              <RefreshIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* ── Filters & KPI Summary Bar ─────────────────────────────────────── */}
      <Paper
        variant="outlined"
        sx={{
          p: 1.5,
          mb: 2,
          borderRadius: '10px',
          bgcolor: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.5,
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
          <TextField
            size="small"
            placeholder="Search employee, task, or part…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ width: 230 }}
          />
          <TextField
            select
            size="small"
            label="Load Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 145 }}
          >
            <MenuItem value="ALL">All Statuses</MenuItem>
            <MenuItem value="OVERLOADED">Overloaded</MenuItem>
            <MenuItem value="OPTIMAL">On Track</MenuItem>
            <MenuItem value="UNDERLOADED">Light Load</MenuItem>
            <MenuItem value="AVAILABLE">Available</MenuItem>
          </TextField>
          {departments.length > 0 && (
            <TextField
              select
              size="small"
              label="Department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="ALL">All Departments</MenuItem>
              {departments.map((d) => (
                <MenuItem key={d} value={d}>
                  {d}
                </MenuItem>
              ))}
            </TextField>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={allExpanded ? <UnfoldLessIcon /> : <UnfoldMoreIcon />}
            onClick={handleExpandToggleAll}
            disabled={filteredRows.length === 0}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {allExpanded ? 'Collapse All Tasks' : 'Expand All Tasks'}
          </Button>
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          {[
            { label: 'Employees', value: stats.total, color: '#0f172a', bg: '#f8fafc' },
            { label: 'Active Tasks', value: stats.totalTasks, color: '#206bc4', bg: '#eff6ff' },
            { label: 'Period Hours', value: `${stats.totalHours}h`, color: '#334155', bg: '#f8fafc' },
            { label: 'Overloaded', value: stats.overloaded, color: '#c2410c', bg: '#fff7ed' },
            { label: 'Available', value: stats.available, color: '#15803d', bg: '#f0fdf4' },
          ].map((pill) => (
            <Box
              key={pill.label}
              sx={{
                px: 1.5,
                py: 0.6,
                borderRadius: '8px',
                bgcolor: pill.bg,
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'baseline',
                gap: 0.75,
              }}
            >
              <Typography sx={{ fontSize: 15, fontWeight: 700, color: pill.color }}>
                {pill.value}
              </Typography>
              <Typography sx={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>
                {pill.label}
              </Typography>
            </Box>
          ))}
          <Box
            sx={{
              px: 1.5,
              py: 0.75,
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              gap: 0.75,
            }}
          >
            <CalendarTodayIcon sx={{ fontSize: 13, color: '#64748b' }} />
            <Typography sx={{ fontSize: 11.5, fontWeight: 600, color: '#475569' }}>
              {fmtFull(fromDate)} — {fmtFull(toDate)}
            </Typography>
          </Box>
        </Stack>
      </Paper>

      {/* ── Loading / Error ────────────────────────────────────────────────── */}
      {isLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={32} sx={{ color: '#206bc4' }} />
        </Box>
      )}
      {isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Failed to load employee load data. Please try again.
        </Alert>
      )}

      {/* ── Timeline Matrix ────────────────────────────────────────────────── */}
      {!isLoading && !isError && (
        <Paper
          variant="outlined"
          sx={{
            overflow: 'auto',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            maxHeight: '72vh',
          }}
        >
          {filteredRows.length === 0 ? (
            <Box sx={{ p: 6, textAlign: 'center' }}>
              <EventAvailableIcon sx={{ fontSize: 40, color: '#cbd5e1', mb: 1 }} />
              <Typography color="textSecondary" sx={{ fontSize: 14 }}>
                No employee load data found for the selected filters and period.
              </Typography>
            </Box>
          ) : (
            <Box
              sx={{
                minWidth: LEFT_PANEL_WIDTH + timelineWidth,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* ── Sticky Header Row ─────────────────────────────────────── */}
              <Box
                sx={{
                  display: 'flex',
                  position: 'sticky',
                  top: 0,
                  zIndex: 30,
                  bgcolor: '#f8fafc',
                  borderBottom: '2px solid #cbd5e1',
                }}
              >
                {/* Sticky Top-Left Corner */}
                <Box
                  sx={{
                    width: LEFT_PANEL_WIDTH,
                    flexShrink: 0,
                    position: 'sticky',
                    left: 0,
                    zIndex: 35,
                    bgcolor: '#f8fafc',
                    borderRight: '2px solid #cbd5e1',
                    height: TOP_HEADER_HEIGHT + SUB_HEADER_HEIGHT,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    px: 2,
                  }}
                >
                  <Box>
                    <Typography
                      sx={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#334155',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                      }}
                    >
                      Employee &amp; Assigned Tasks
                    </Typography>
                    <Typography sx={{ fontSize: 10.5, color: '#64748b' }}>
                      Task count · Period hours · Start → End
                    </Typography>
                  </Box>
                  <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: '#64748b' }}>
                    Status
                  </Typography>
                </Box>

                {/* Timeline Headers (Top group + Bucket sub-header) */}
                <Box sx={{ width: timelineWidth, flexShrink: 0 }}>
                  {/* Top group header (Month or Year) */}
                  <Box
                    sx={{
                      display: 'flex',
                      height: TOP_HEADER_HEIGHT,
                      borderBottom: '1px solid #e2e8f0',
                    }}
                  >
                    {topHeaders.map((th, idx) => (
                      <Box
                        key={`${th.label}-${idx}`}
                        sx={{
                          width: th.width,
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRight: '1px solid #cbd5e1',
                        }}
                      >
                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                          {th.label}
                        </Typography>
                      </Box>
                    ))}
                  </Box>

                  {/* Sub-header (Day / Week / Month columns) */}
                  <Box sx={{ display: 'flex', height: SUB_HEADER_HEIGHT }}>
                    {buckets.map((b) => (
                      <Box
                        key={b.key}
                        sx={{
                          width: b.width,
                          flexShrink: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRight: '1px solid #e2e8f0',
                          bgcolor: b.isCurrent
                            ? '#dbeafe'
                            : b.isOffDay
                              ? '#f1f5f9'
                              : '#f8fafc',
                        }}
                      >
                        <Typography
                          sx={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: b.isCurrent ? '#1d4ed8' : b.isOffDay ? '#94a3b8' : '#1e293b',
                            lineHeight: 1.2,
                          }}
                        >
                          {b.primaryLabel}
                        </Typography>
                        <Typography
                          sx={{
                            fontSize: 10,
                            fontWeight: 500,
                            color: b.isCurrent ? '#2563eb' : '#64748b',
                            lineHeight: 1.2,
                          }}
                        >
                          {b.secondaryLabel}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>

              {/* ── Employee Rows + Expanded Task Sub-Rows ────────────────── */}
              {filteredRows.map((row) => {
                const isExpanded = expandedIds.has(row.employeeId);
                return (
                  <React.Fragment key={row.employeeId}>
                    {/* Employee Summary Row */}
                    <Box sx={{ display: 'flex' }}>
                      {/* Sticky Left Employee Cell */}
                      <Box
                        sx={{
                          width: LEFT_PANEL_WIDTH,
                          height: EMP_ROW_HEIGHT,
                          flexShrink: 0,
                          position: 'sticky',
                          left: 0,
                          zIndex: 20,
                          bgcolor: '#ffffff',
                          borderRight: '2px solid #cbd5e1',
                          borderBottom: '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          px: 1.25,
                          gap: 1,
                          '&:hover': { bgcolor: '#f8fafc' },
                        }}
                      >
                        <Tooltip title={isExpanded ? 'Hide tasks' : 'Show each task & dates'}>
                          <IconButton
                            size="small"
                            onClick={() => toggleExpand(row.employeeId)}
                            sx={{ p: 0.4, color: '#475569' }}
                          >
                            {isExpanded ? (
                              <ExpandMoreIcon fontSize="small" />
                            ) : (
                              <ChevronRightIcon fontSize="small" />
                            )}
                          </IconButton>
                        </Tooltip>

                        <Avatar
                          src={row.profilePhotoUrl ?? undefined}
                          sx={{
                            width: 32,
                            height: 32,
                            fontSize: 12,
                            bgcolor: '#e2e8f0',
                            color: '#334155',
                            flexShrink: 0,
                          }}
                        >
                          <PersonIcon sx={{ fontSize: 16 }} />
                        </Avatar>

                        <Box
                          sx={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                          onClick={() => toggleExpand(row.employeeId)}
                        >
                          <Stack direction="row" spacing={0.75} alignItems="center">
                            <Typography
                              sx={{
                                fontSize: 13,
                                fontWeight: 700,
                                color: '#0f172a',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {row.displayName}
                            </Typography>
                            <Chip
                              size="small"
                              label={`${row.activeTaskCount}t`}
                              sx={{
                                height: 18,
                                fontSize: 10,
                                fontWeight: 700,
                                bgcolor: '#f1f5f9',
                                color: '#334155',
                              }}
                            />
                          </Stack>
                          <Typography
                            sx={{
                              fontSize: 10.5,
                              color: '#64748b',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {row.periodAssignedHours}h / {row.periodCapacityHours}h ({row.utilizationPct}%)
                            {row.loadedUntil ? ` · Until ${fmtShort(row.loadedUntil)}` : ' · Free'}
                          </Typography>
                        </Box>

                        <StatusBadge status={row.loadStatus} />

                        <Tooltip title="View task schedule table">
                          <IconButton
                            size="small"
                            onClick={() => setDrawerRow(row)}
                            sx={{ p: 0.5, color: '#64748b' }}
                          >
                            <FormatListBulletedIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      </Box>

                      {/* Right Period Load Cells (Day / Week / Month) */}
                      <Box
                        sx={{
                          width: timelineWidth,
                          height: EMP_ROW_HEIGHT,
                          flexShrink: 0,
                          display: 'flex',
                          borderBottom: '1px solid #e2e8f0',
                          bgcolor: '#ffffff',
                        }}
                      >
                        {buckets.map((b) => {
                          const m = getBucketCellMetrics(row, b, offDaysSet);
                          const colors = getHeatColors(
                            m.hours,
                            m.capacity,
                            m.hasOverloadedDay,
                            b.isOffDay,
                            m.leaveHours,
                          );

                          return (
                            <Tooltip
                              key={b.key}
                              arrow
                              placement="top"
                              title={
                                <Box sx={{ p: 0.5 }}>
                                  <Typography sx={{ fontWeight: 700, fontSize: 12 }}>
                                    {row.displayName} — {b.primaryLabel} ({b.secondaryLabel})
                                  </Typography>
                                  <Typography sx={{ fontSize: 11 }}>
                                    Loaded: {m.hours}h / {m.capacity}h capacity ({m.pct}%)
                                  </Typography>
                                  <Typography sx={{ fontSize: 11 }}>
                                    Active tasks in period: {m.taskCount}
                                  </Typography>
                                  {m.leaveHours > 0 && (
                                    <Typography sx={{ fontSize: 11, color: '#fde047' }}>
                                      Approved leave: {m.leaveHours}h
                                    </Typography>
                                  )}
                                  {m.hasOverloadedDay && (
                                    <Typography sx={{ fontSize: 11, color: '#fdba74' }}>
                                      Contains day(s) exceeding {row.dailyCapacityHours}h/day
                                    </Typography>
                                  )}
                                </Box>
                              }
                            >
                              <Box
                                onClick={() => toggleExpand(row.employeeId)}
                                sx={{
                                  width: b.width,
                                  height: '100%',
                                  flexShrink: 0,
                                  borderRight: '1px solid #f1f5f9',
                                  p: 0.6,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  bgcolor: b.isCurrent ? '#eff6ff44' : 'transparent',
                                }}
                              >
                                <Box
                                  sx={{
                                    width: '100%',
                                    height: '100%',
                                    borderRadius: '6px',
                                    bgcolor: colors.bg,
                                    border: `1px solid ${colors.border}`,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    px: 0.5,
                                    position: 'relative',
                                  }}
                                >
                                  {m.hasOverloadedDay && viewMode !== 'day' && (
                                    <WarningAmberIcon
                                      sx={{
                                        position: 'absolute',
                                        top: 3,
                                        right: 3,
                                        fontSize: 12,
                                        color: '#ea580c',
                                      }}
                                    />
                                  )}

                                  {m.hours > 0 ? (
                                    <>
                                      <Typography
                                        sx={{
                                          fontSize: viewMode === 'day' ? 11.5 : 11,
                                          fontWeight: 700,
                                          color: colors.text,
                                          lineHeight: 1.15,
                                        }}
                                      >
                                        {viewMode === 'day'
                                          ? `${m.hours}h`
                                          : `${m.hours}h / ${m.capacity}h`}
                                      </Typography>
                                      {viewMode !== 'day' && (
                                        <LinearProgress
                                          variant="determinate"
                                          value={Math.min(100, m.pct)}
                                          sx={{
                                            width: '85%',
                                            height: 4,
                                            borderRadius: 2,
                                            my: 0.35,
                                            bgcolor: '#e2e8f0',
                                            '& .MuiLinearProgress-bar': { bgcolor: colors.bar },
                                          }}
                                        />
                                      )}
                                      <Typography
                                        sx={{
                                          fontSize: 9.5,
                                          fontWeight: 600,
                                          color: '#64748b',
                                          lineHeight: 1.1,
                                        }}
                                      >
                                        {m.taskCount} {m.taskCount === 1 ? 'task' : 'tasks'}
                                        {viewMode !== 'day' ? ` · ${m.pct}%` : ''}
                                      </Typography>
                                    </>
                                  ) : (
                                    <Typography
                                      sx={{
                                        fontSize: 10,
                                        fontWeight: 600,
                                        color: colors.text,
                                      }}
                                    >
                                      {m.leaveHours > 0
                                        ? 'Leave'
                                        : b.isOffDay
                                          ? 'Off'
                                          : '—'}
                                    </Typography>
                                  )}
                                </Box>
                              </Box>
                            </Tooltip>
                          );
                        })}
                      </Box>
                    </Box>

                    {/* Expanded Task Sub-Rows (1 dedicated row per task — no overlap!) */}
                    {isExpanded && (
                      row.tasks.length === 0 ? (
                        <Box sx={{ display: 'flex' }}>
                          <Box
                            sx={{
                              width: LEFT_PANEL_WIDTH,
                              height: 40,
                              flexShrink: 0,
                              position: 'sticky',
                              left: 0,
                              zIndex: 20,
                              bgcolor: '#fafbfc',
                              borderRight: '2px solid #cbd5e1',
                              borderBottom: '1px solid #e2e8f0',
                              display: 'flex',
                              alignItems: 'center',
                              pl: 6.5,
                            }}
                          >
                            <Typography sx={{ fontSize: 11.5, color: '#94a3b8', fontStyle: 'italic' }}>
                              No active or overlapping tasks in this period
                            </Typography>
                          </Box>
                          <Box
                            sx={{
                              width: timelineWidth,
                              height: 40,
                              flexShrink: 0,
                              bgcolor: '#fafbfc',
                              borderBottom: '1px solid #e2e8f0',
                            }}
                          />
                        </Box>
                      ) : (
                        row.tasks.map((task) => {
                          const st = TASK_STATUS_STYLE[task.status] ?? TASK_STATUS_STYLE.NOT_STARTED;
                          return (
                            <Box key={`${row.employeeId}-${task.taskId}`} sx={{ display: 'flex' }}>
                              {/* Left Task Metadata Cell */}
                              <Box
                                sx={{
                                  width: LEFT_PANEL_WIDTH,
                                  height: TASK_ROW_HEIGHT,
                                  flexShrink: 0,
                                  position: 'sticky',
                                  left: 0,
                                  zIndex: 20,
                                  bgcolor: '#fafbfc',
                                  borderRight: '2px solid #cbd5e1',
                                  borderBottom: '1px solid #f1f5f9',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  pl: 4.5,
                                  pr: 1.5,
                                  gap: 1,
                                }}
                              >
                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                  <Stack direction="row" spacing={0.75} alignItems="center">
                                    <Typography
                                      sx={{
                                        fontSize: 11,
                                        fontWeight: 700,
                                        color: st.color,
                                        flexShrink: 0,
                                      }}
                                    >
                                      {task.taskCode}
                                    </Typography>
                                    <Typography
                                      sx={{
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        color: '#1e293b',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {task.taskTitle}
                                    </Typography>
                                  </Stack>
                                  <Typography
                                    sx={{
                                      fontSize: 10.5,
                                      color: '#64748b',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {task.partNumber ? `${task.partNumber} · ` : ''}
                                    {task.startDate && task.endDate
                                      ? `${fmtShort(task.startDate)} → ${fmtShort(task.endDate)}`
                                      : 'No dates'}
                                    {` · ${task.assignedHours}h`}
                                    {task.dailyHours > 0 ? ` (${task.dailyHours}h/d)` : ''}
                                  </Typography>
                                </Box>

                                <Chip
                                  size="small"
                                  label={st.label}
                                  sx={{
                                    height: 18,
                                    fontSize: 9.5,
                                    fontWeight: 600,
                                    bgcolor: st.bg,
                                    color: st.color,
                                    flexShrink: 0,
                                  }}
                                />
                              </Box>

                              {/* Right Task Gantt Lane */}
                              <Box sx={{ width: timelineWidth, flexShrink: 0 }}>
                                <TaskGanttLane
                                  task={task}
                                  buckets={buckets}
                                  viewMode={viewMode}
                                  offDaysSet={offDaysSet}
                                />
                              </Box>
                            </Box>
                          );
                        })
                      )
                    )}
                  </React.Fragment>
                );
              })}
            </Box>
          )}
        </Paper>
      )}

      {/* ── Legend ─────────────────────────────────────────────────────────── */}
      <Box sx={{ mt: 2, display: 'flex', gap: 2.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography
          sx={{
            fontSize: 11,
            color: '#64748b',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
          }}
        >
          Cell Load:
        </Typography>
        {[
          { label: 'Free (0h)', bg: '#ffffff', border: '#cbd5e1' },
          { label: 'Light (< 75%)', bg: '#f0fdf4', border: '#86efac' },
          { label: 'Optimal (75–100%)', bg: '#eff6ff', border: '#93c5fd' },
          { label: 'Overloaded (> 100%)', bg: '#fff7ed', border: '#fdba74' },
          { label: 'Leave', bg: '#fef9c3', border: '#fde047' },
          { label: 'Holiday / Off', bg: '#f1f5f9', border: '#e2e8f0' },
        ].map((item) => (
          <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box
              sx={{
                width: 14,
                height: 14,
                borderRadius: '3px',
                bgcolor: item.bg,
                border: `1px solid ${item.border}`,
              }}
            />
            <Typography sx={{ fontSize: 11.5, color: '#475569' }}>{item.label}</Typography>
          </Box>
        ))}
        <Divider orientation="vertical" flexItem />
        <Typography sx={{ fontSize: 11.5, color: '#64748b', ml: 'auto' }}>
          Click an employee row to expand each task timeline · Click the list icon for a full
          schedule table
        </Typography>
      </Box>

      {/* ── Task Breakdown Drawer ──────────────────────────────────────────── */}
      <EmployeeDetailDrawer row={drawerRow} onClose={() => setDrawerRow(null)} />
    </Box>
  );
};

export default EmployeeLoadPage;
