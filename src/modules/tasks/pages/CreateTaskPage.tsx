import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Box,
  Button,
  Card,
  CardContent,
  FormControl,
  FormHelperText,
  Grid,
  MenuItem,
  Select,
  TextField,
  Typography,
  Alert,
  CircularProgress,
  Autocomplete,
  InputLabel,
  Divider,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import CloseIcon from '@mui/icons-material/Close';
import AssignmentIcon from '@mui/icons-material/Assignment';

import {
  useCreateTask,
  useGetProjectDetailsByPart,
  useGetNextTaskCode,
  useGetTask,
  useUpdateTask,
  useGetEmployeeAvailability,
} from '../services/taskService';
import { useGetParts } from '../../projects/services/projectService';
import { useGetWorkingHours, useCalculateEndDate, useGetCalendarSettings } from '../../master-data/services/calendarConfigService';
import { useGetEmployeesLookup, useGetDepartmentsLookup, useGetTeamsLookup } from '../../hr/services/hrService';
import type { TaskCreate } from '../types';
import { parseError } from '../../../utils/api';
import { TaskTitleDropdown } from '../../master-data/components/TaskTitleDropdown';

// ==========================================
// SCHEMA
// ==========================================

const taskFormSchema = z.object({
  taskCode: z.string().min(1, 'Task Code is required'),
  projectId: z.string().min(1, 'No project is associated with the selected Part Number.'),
  title: z.string().min(2, 'Title must be at least 2 characters'),
  description: z.string().optional(),
  scopeOfWorkId: z.string().optional(),
  teamId: z.string().min(1, 'Team is required'),
  departmentCategory: z.string().min(1, 'Department Category is required'),
  status: z
    .enum(['NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED', 'REOPENED']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  estimatedHours: z.preprocess(
    (val) => (val === '' || val === undefined ? undefined : Number(val)),
    z.number().min(0).optional()
  ),
  plannedStartDate: z.string().optional(),
  plannedEndDate: z.string().optional(),
  plannedDeliveryDate: z.string().optional(),
  remarks: z.string().optional(),
  assignedEmployeeId: z.string().optional(),
});

type TaskFormInputs = z.infer<typeof taskFormSchema>;


const STATUS_OPTIONS = [
  { value: 'NOT_STARTED', label: 'Yet To Start' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'ON_HOLD', label: 'On Hold' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'REOPENED', label: 'Rework Reopened' },
];

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

// ==========================================
// SECTION LABEL HELPER
// ==========================================

const SectionLabel: React.FC<{ label: string }> = ({ label }) => (
  <Box sx={{ mb: 2, mt: 1 }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'primary.main', textTransform: 'uppercase', fontSize: '0.72rem', letterSpacing: 1 }}>
      {label}
    </Typography>
    <Divider sx={{ mt: 0.5 }} />
  </Box>
);

// ==========================================
// MAIN COMPONENT
// ==========================================

export const CreateTaskPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  const isEditMode = !!id;
  const rawFrom = (location.state as { from?: unknown } | null)?.from;
  const returnTo =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//')
      ? rawFrom
      : '/tasks';

  const [submitError, setSubmitError] = useState<string | null>(null);

  // Part Number lookup states
  const [selectedPartNumber, setSelectedPartNumber] = useState<string>('');
  const [projectDetails, setProjectDetails] = useState<any>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Fetch task if in edit mode
  const { data: taskToEdit, isLoading: taskLoading } = useGetTask(id || '');

  // Project options — fetch all active projects for the dropdown
  const { data: partsData, isLoading: projectsLoading } = useGetParts({ limit: 500 });
  const projects = partsData?.parts ?? [];

  // Active employees for task assignment (auth-only reference lookup)
  const { data: activeEmployees = [] } = useGetEmployeesLookup();

  // Fetch departments from DB (auth-only reference lookup)
  const { data: departments = [] } = useGetDepartmentsLookup();

  // Fetch project details reactively
  const { data: fetchedDetails, error: fetchError, isLoading: detailsLoading } = useGetProjectDetailsByPart(selectedPartNumber);



  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    setError,
    clearErrors,
    reset,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<TaskFormInputs>({
    resolver: zodResolver(taskFormSchema) as any,
    defaultValues: {
      taskCode: '',
      projectId: '',
      title: '',
      description: '',
      scopeOfWorkId: '',
      teamId: '',
      departmentCategory: '' as any,
      status: 'NOT_STARTED',
      priority: 'MEDIUM',
      estimatedHours: undefined,
      plannedStartDate: '',
      plannedEndDate: '',
      plannedDeliveryDate: '',
      remarks: '',
      assignedEmployeeId: '',
    },
  });

  const { data: calendarSettings } = useGetCalendarSettings();

  // Today in YYYY-MM-DD — used as min for date pickers in create mode
  const today = React.useMemo(() => new Date().toISOString().split('T')[0], []);

  const watchedProjectId = watch('projectId');
  const watchedDeptCat = watch('departmentCategory');

  // Resolve matching department ID from DB list
  const selectedDeptId = React.useMemo(() => {
    return departments.find((d) => d.code === watchedDeptCat)?.id;
  }, [watchedDeptCat, departments]);

  // Fetch teams for the selected department (auth-only reference lookup)
  const { data: teams = [] } = useGetTeamsLookup(selectedDeptId || undefined);
  const displayTeams = selectedDeptId ? teams : [];

  console.log('DEBUG TEAMS:', {
    departmentsCount: departments.length,
    watchedDeptCat,
    selectedDeptId,
    teams,
    displayTeams,
  });

  // Reset team field if department changes
  useEffect(() => {
    if (dirtyFields.departmentCategory) {
      setValue('teamId', '');
    }
  }, [watchedDeptCat, setValue, dirtyFields.departmentCategory]);

  const watchedTeamId = watch('teamId');

  // Sort employees so members of the selected team/department appear at the top,
  // while keeping ALL active employees available for searching & assignment ("everyone's names").
  const sortedEmployees = React.useMemo(() => {
    if (!watchedTeamId && !selectedDeptId) return activeEmployees;
    return [...activeEmployees].sort((a, b) => {
      const aMatch = watchedTeamId ? a.teamId === watchedTeamId : a.departmentId === selectedDeptId;
      const bMatch = watchedTeamId ? b.teamId === watchedTeamId : b.departmentId === selectedDeptId;
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
      return 0;
    });
  }, [watchedTeamId, selectedDeptId, activeEmployees]);

  // Reset assignee if selected team changes
  useEffect(() => {
    if (dirtyFields.teamId) {
      setValue('assignedEmployeeId', '');
    }
  }, [watchedTeamId, setValue, dirtyFields.teamId]);

  const plannedStartDate = watch('plannedStartDate');
  const plannedEndDate = watch('plannedEndDate');
  const estimatedHours = watch('estimatedHours');
  const watchedAssignedEmployeeId = watch('assignedEmployeeId');

  const [autoScheduledMsg, setAutoScheduledMsg] = useState<string | null>(null);
  const [lastAutoScheduledEmployee, setLastAutoScheduledEmployee] = useState<string | null>(null);

  const projectPlannedStartDate: string | null = projectDetails?.plannedStartDate ?? null;
  const projectPlannedEndDate: string | null = projectDetails?.plannedEndDate ?? null;
  const minStartDate = !isEditMode
    ? (projectPlannedStartDate && projectPlannedStartDate > today ? projectPlannedStartDate : today)
    : (projectPlannedStartDate ?? undefined);

  // Query backend employee availability (uses calendar_settings.working_hours_per_day + WorkingDayEngine rules)
  const { data: employeeAvailability, isFetching: isAvailabilityFetching } = useGetEmployeeAvailability(
    watchedAssignedEmployeeId || undefined,
    {
      minStartDate,
      startDate: plannedStartDate || undefined,
      endDate: plannedEndDate || undefined,
      hours: estimatedHours && Number(estimatedHours) > 0 ? Number(estimatedHours) : undefined,
      excludeTaskId: isEditMode ? id : undefined,
    }
  );

  // Auto-schedule next available start date for the assignee based on remaining daily hours
  useEffect(() => {
    if (!isEditMode && watchedAssignedEmployeeId && employeeAvailability) {
      if (lastAutoScheduledEmployee === watchedAssignedEmployeeId) {
        return;
      }

      const employeeName =
        activeEmployees.find((e) => e.id === watchedAssignedEmployeeId)?.displayName || 'Employee';
      const recStart = employeeAvailability.recommendedStartDate;
      const dailyHrs = employeeAvailability.workingHoursPerDay;
      const bookedOnFirst = employeeAvailability.bookedOnFirstWorkingDate;
      const freeOnRec = employeeAvailability.freeOnRecommendedStart;

      setValue('plannedStartDate', recStart, { shouldValidate: true });
      setLastAutoScheduledEmployee(watchedAssignedEmployeeId);

      if (recStart !== employeeAvailability.firstWorkingDate) {
        setAutoScheduledMsg(
          `Auto-scheduled Planned Start Date to ${recStart} because ${employeeName} is fully booked (${bookedOnFirst}h/${dailyHrs}h) on ${employeeAvailability.firstWorkingDate}.`
        );
      } else if (bookedOnFirst > 0) {
        setAutoScheduledMsg(
          `${employeeName} has ${bookedOnFirst}h booked on ${recStart} (${freeOnRec}h of ${dailyHrs}h/day remaining) — scheduled starting ${recStart}.`
        );
      } else {
        setAutoScheduledMsg(null);
      }
    } else if (!watchedAssignedEmployeeId) {
      setLastAutoScheduledEmployee(null);
      setAutoScheduledMsg(null);
    }
  }, [
    watchedAssignedEmployeeId,
    employeeAvailability,
    isEditMode,
    setValue,
    activeEmployees,
    lastAutoScheduledEmployee,
  ]);

  // Fetch next available task code from server (bypasses RBAC, scans ALL tasks)
  const { data: nextCodeData } = useGetNextTaskCode(watchedProjectId);

  // Auto-calculate Planned End Date via backend when Start Date or Estimated Hours change
  // When an assignee is selected, account for their already-booked hours on those days.
  const { data: backendEndDate } = useCalculateEndDate(
    !watchedAssignedEmployeeId ? plannedStartDate : undefined,
    !watchedAssignedEmployeeId ? estimatedHours : undefined
  );
  useEffect(() => {
    if (watchedAssignedEmployeeId) {
      if (plannedStartDate && estimatedHours && Number(estimatedHours) > 0 && employeeAvailability?.suggestedEndDateForStart) {
        setValue('plannedEndDate', employeeAvailability.suggestedEndDateForStart, { shouldValidate: true });
      }
    } else if (backendEndDate) {
      setValue('plannedEndDate', backendEndDate, { shouldValidate: true });
    }
  }, [watchedAssignedEmployeeId, plannedStartDate, estimatedHours, employeeAvailability?.suggestedEndDateForStart, backendEndDate, setValue]);

  // Capacity is computed by the backend (uses calendar_settings.working_hours_per_day + employee bookings)
  const { data: availableCapacityRaw } = useGetWorkingHours(
    !watchedAssignedEmployeeId ? plannedStartDate : undefined,
    !watchedAssignedEmployeeId ? plannedEndDate : undefined
  );
  const usingEmployeeCapacity = !!(watchedAssignedEmployeeId && employeeAvailability);
  const capacityLoaded = usingEmployeeCapacity
    ? !!(plannedStartDate && plannedEndDate) && !isAvailabilityFetching
    : availableCapacityRaw !== undefined;
  const availableCapacity = usingEmployeeCapacity
    ? employeeAvailability.availableCapacity
    : (availableCapacityRaw ?? 0);
  const calendarCapacityForRange = usingEmployeeCapacity
    ? employeeAvailability.calendarCapacity
    : availableCapacity;
  const bookedHoursForRange = usingEmployeeCapacity ? employeeAvailability.bookedHours : 0;
  const effectiveDailyHours = usingEmployeeCapacity
    ? employeeAvailability.workingHoursPerDay
    : calendarSettings?.workingHoursPerDay;
  const selectedAssigneeName =
    activeEmployees.find((e) => e.id === watchedAssignedEmployeeId)?.displayName || 'Assignee';

  // Flag capacity exceeded when BOTH dates are provided, capacity is loaded, and effort > available capacity
  const isCapacityExceeded = !!(
    plannedStartDate &&
    plannedEndDate &&
    capacityLoaded &&
    estimatedHours &&
    Number(estimatedHours) > 0 &&
    Number(estimatedHours) > availableCapacity
  );
  const capacityExceededMessage =
    usingEmployeeCapacity && bookedHoursForRange > 0
      ? `Estimated hours exceed ${selectedAssigneeName}'s remaining capacity (${availableCapacity}h available of ${calendarCapacityForRange}h calendar, ${bookedHoursForRange}h already booked).`
      : 'Estimated hours exceed available working hours between selected dates.';

  // Part estimated hours budget check (sum of all active non-cancelled tasks <= Part estimated hours)
  const watchedStatus = watch('status');
  const partEstimatedHours: number | null =
    typeof projectDetails?.estimatedHours === 'number' ? projectDetails.estimatedHours : null;
  const partAllocatedHours: number =
    typeof projectDetails?.allocatedTaskHours === 'number' ? projectDetails.allocatedTaskHours : 0;

  const otherTasksAllocatedHours = React.useMemo(() => {
    if (isEditMode && taskToEdit && taskToEdit.projectId === projectDetails?.projectId) {
      const ownHours =
        taskToEdit.isActive !== false && taskToEdit.status !== 'CANCELLED'
          ? Number(taskToEdit.estimatedHours || 0)
          : 0;
      return Math.max(0, Math.round((partAllocatedHours - ownHours) * 100) / 100);
    }
    return Math.round(partAllocatedHours * 100) / 100;
  }, [isEditMode, taskToEdit, projectDetails?.projectId, partAllocatedHours]);

  const remainingPartHours: number | null =
    partEstimatedHours !== null
      ? Math.max(0, Math.round((partEstimatedHours - otherTasksAllocatedHours) * 100) / 100)
      : null;

  const numericEstimatedHours = Number(estimatedHours ?? 0);
  const isPartBudgetExceeded =
    watchedStatus !== 'CANCELLED' &&
    remainingPartHours !== null &&
    estimatedHours !== undefined &&
    Math.round(numericEstimatedHours * 100) / 100 > remainingPartHours;

  // Real-time part budget + capacity error handling
  useEffect(() => {
    if (isPartBudgetExceeded) {
      setError('estimatedHours', {
        type: 'manual',
        message: `Exceeds Part's remaining estimated hours (${remainingPartHours}h remaining of ${partEstimatedHours}h total).`,
      });
    } else if (isCapacityExceeded) {
      setError('estimatedHours', {
        type: 'manual',
        message: capacityExceededMessage,
      });
    } else {
      clearErrors('estimatedHours');
    }
  }, [
    isPartBudgetExceeded,
    remainingPartHours,
    partEstimatedHours,
    isCapacityExceeded,
    capacityExceededMessage,
    setError,
    clearErrors,
  ]);

  // Real-time project date boundaries + past date validation
  useEffect(() => {
    if (!isEditMode && plannedStartDate && plannedStartDate < today) {
      setError('plannedStartDate', { type: 'manual', message: 'Start date cannot be in the past.' });
    } else if (plannedStartDate && projectPlannedStartDate && plannedStartDate < projectPlannedStartDate) {
      setError('plannedStartDate', {
        type: 'manual',
        message: `Cannot be before part start date (${projectPlannedStartDate}).`,
      });
    } else if (plannedStartDate && projectPlannedEndDate && plannedStartDate > projectPlannedEndDate) {
      setError('plannedStartDate', {
        type: 'manual',
        message: `Cannot exceed part end date (${projectPlannedEndDate}).`,
      });
    } else {
      clearErrors('plannedStartDate');
    }
  }, [plannedStartDate, today, isEditMode, projectPlannedStartDate, projectPlannedEndDate, setError, clearErrors]);

  useEffect(() => {
    if (!isEditMode && plannedEndDate && plannedEndDate < today) {
      setError('plannedEndDate', { type: 'manual', message: 'End date cannot be in the past.' });
    } else if (plannedEndDate && projectPlannedStartDate && plannedEndDate < projectPlannedStartDate) {
      setError('plannedEndDate', {
        type: 'manual',
        message: `Cannot be before part start date (${projectPlannedStartDate}).`,
      });
    } else if (plannedEndDate && projectPlannedEndDate && plannedEndDate > projectPlannedEndDate) {
      setError('plannedEndDate', {
        type: 'manual',
        message: `Cannot exceed part end date (${projectPlannedEndDate}).`,
      });
    } else if (plannedStartDate && plannedEndDate && plannedEndDate < plannedStartDate) {
      setError('plannedEndDate', {
        type: 'manual',
        message: 'End date cannot be before start date.',
      });
    } else {
      clearErrors('plannedEndDate');
    }
  }, [plannedEndDate, plannedStartDate, today, isEditMode, projectPlannedStartDate, projectPlannedEndDate, setError, clearErrors]);

  // Handle Lookup changes and populate states
  useEffect(() => {
    if (selectedPartNumber === '') {
      setProjectDetails(null);
      setLookupError(null);
      if (!isEditMode) {
        setValue('projectId', '');
        setValue('taskCode', '');
      }
      return;
    }

    if (fetchedDetails) {
      setProjectDetails(fetchedDetails);
      setLookupError(null);
      setValue('projectId', fetchedDetails.projectId, { shouldValidate: true });
    } else if (fetchError) {
      setProjectDetails(null);
      const errMsg = parseError(fetchError) || 'No project is associated with the selected Part Number.';
      setLookupError(errMsg);
      if (!isEditMode) {
        setValue('projectId', '');
        setValue('taskCode', '');
      }
    }
  }, [fetchedDetails, fetchError, selectedPartNumber, setValue, isEditMode]);

  // Pre-populate form in edit mode
  useEffect(() => {
    if (isEditMode && taskToEdit) {
      reset({
        taskCode: taskToEdit.taskCode,
        projectId: taskToEdit.projectId,
        title: taskToEdit.title,
        description: taskToEdit.description || '',
        scopeOfWorkId: taskToEdit.scopeOfWorkId || '',
        teamId: taskToEdit.teamId || '',
        departmentCategory: taskToEdit.departmentCategory || '',
        status: taskToEdit.status,
        priority: taskToEdit.priority,
        estimatedHours: taskToEdit.estimatedHours,
        plannedStartDate: taskToEdit.plannedStartDate || '',
        plannedEndDate: taskToEdit.plannedEndDate || '',
        plannedDeliveryDate: taskToEdit.plannedDeliveryDate || '',
        remarks: taskToEdit.remarks || '',
        assignedEmployeeId: taskToEdit.assignments?.[0]?.employeeId || '',
      });

      const matchedPart = projects.find((p) => p.id === taskToEdit.projectId)?.partNumber;
      const parts = taskToEdit.taskCode.split('-');
      const fallbackPart = parts.length > 1 ? parts.slice(0, -1).join('-') : '';
      const resolvedPartNumber = taskToEdit.partNumber || matchedPart || fallbackPart;
      if (resolvedPartNumber) {
        setSelectedPartNumber(resolvedPartNumber);
      }
    }
  }, [isEditMode, taskToEdit, reset]);

  // Fallback for edit mode if part list finishes loading after taskToEdit
  useEffect(() => {
    if (isEditMode && taskToEdit && !selectedPartNumber && projects.length > 0) {
      const matchedPart = projects.find((p) => p.id === taskToEdit.projectId)?.partNumber;
      if (matchedPart) {
        setSelectedPartNumber(matchedPart);
      }
    }
  }, [isEditMode, taskToEdit, selectedPartNumber, projects]);

  // Handle auto-generation of task code suffix using server-provided next code
  useEffect(() => {
    if (!isEditMode && selectedPartNumber && watchedProjectId && nextCodeData?.next_code) {
      setValue('taskCode', nextCodeData.next_code, { shouldValidate: true });
    }
  }, [isEditMode, nextCodeData, selectedPartNumber, watchedProjectId, setValue]);

  const onSubmit = async (data: TaskFormInputs) => {
    // Block submit if task hours exceed Part's remaining estimated hours
    if (isPartBudgetExceeded) {
      setError('estimatedHours', {
        type: 'manual',
        message: `Exceeds Part's remaining estimated hours (${remainingPartHours}h remaining of ${partEstimatedHours}h total).`,
      });
      return;
    }

    // Block submit if capacity exceeded (validated live via calendar + assignee availability)
    if (isCapacityExceeded) {
      setError('estimatedHours', {
        type: 'manual',
        message: capacityExceededMessage,
      });
      return;
    }

    // Guard: no past dates in create mode
    if (!isEditMode) {
      if (data.plannedStartDate && data.plannedStartDate < today) {
        setError('plannedStartDate', { type: 'manual', message: 'Start date cannot be in the past.' });
        return;
      }
      if (data.plannedEndDate && data.plannedEndDate < today) {
        setError('plannedEndDate', { type: 'manual', message: 'End date cannot be in the past.' });
        return;
      }
    }

    // Guard: task dates must fall within Part's planned date range
    if (data.plannedStartDate && projectPlannedStartDate && data.plannedStartDate < projectPlannedStartDate) {
      setError('plannedStartDate', {
        type: 'manual',
        message: `Cannot be before part start date (${projectPlannedStartDate}).`,
      });
      return;
    }
    if (data.plannedStartDate && projectPlannedEndDate && data.plannedStartDate > projectPlannedEndDate) {
      setError('plannedStartDate', {
        type: 'manual',
        message: `Cannot exceed part end date (${projectPlannedEndDate}).`,
      });
      return;
    }
    if (data.plannedEndDate && projectPlannedStartDate && data.plannedEndDate < projectPlannedStartDate) {
      setError('plannedEndDate', {
        type: 'manual',
        message: `Cannot be before part start date (${projectPlannedStartDate}).`,
      });
      return;
    }
    if (data.plannedEndDate && projectPlannedEndDate && data.plannedEndDate > projectPlannedEndDate) {
      setError('plannedEndDate', {
        type: 'manual',
        message: `Cannot exceed part end date (${projectPlannedEndDate}).`,
      });
      return;
    }
    if (data.plannedStartDate && data.plannedEndDate && data.plannedEndDate < data.plannedStartDate) {
      setError('plannedEndDate', {
        type: 'manual',
        message: 'End date cannot be before start date.',
      });
      return;
    }

    setSubmitError(null);
    try {
      const payload: TaskCreate = {
        taskCode: data.taskCode,
        projectId: data.projectId,
        title: data.title,
        description: data.description || undefined,
        scopeOfWorkId: data.scopeOfWorkId || undefined,
        teamId: data.teamId || undefined,
        departmentCategory: data.departmentCategory || undefined,
        status: data.status,
        priority: data.priority,
        estimatedHours: data.estimatedHours,
        plannedStartDate: data.plannedStartDate || undefined,
        plannedEndDate: data.plannedEndDate || undefined,
        plannedDeliveryDate: data.plannedDeliveryDate || undefined,
        remarks: data.remarks || undefined,
        assignedEmployeeId: data.assignedEmployeeId || undefined,
      };

      if (isEditMode && id) {
        await updateMutation.mutateAsync({ id, data: payload });
      } else {
        await createMutation.mutateAsync(payload);
      }
      navigate(returnTo);
    } catch (err: any) {
      setSubmitError(parseError(err));
    }
  };

  if (isEditMode && taskLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', maxWidth: 900, mx: 'auto' }}>
      {/* Page Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 1.5 }}>
          <AssignmentIcon color="primary" sx={{ fontSize: 28 }} />
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              {isEditMode ? 'Edit Engineering Task' : 'Create Engineering Task'}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              {isEditMode ? 'Update task details and assignments' : 'Add a new part or work item to the system'}
            </Typography>
          </Box>
        </Box>
        <Button
          variant="outlined"
          color="secondary"
          startIcon={<CloseIcon />}
          onClick={() => navigate(returnTo)}
        >
          Cancel
        </Button>
      </Box>

      {/* Error Banner */}
      {submitError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSubmitError(null)}>
          {submitError}
        </Alert>
      )}

      {lookupError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setLookupError(null)}>
          {lookupError}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Card sx={{ mb: 3 }}>
          <CardContent sx={{ p: 3 }}>
            {/* IDENTIFICATION */}
            <SectionLabel label="Part Identification" />
            <Grid container spacing={3}>
              {/* Part Number Dropdown */}
              <Grid size={{ xs: 12, sm: 6 }}>
                <Autocomplete
                  options={projects}
                  loading={projectsLoading}
                  value={projects.find((p) => p.partNumber === selectedPartNumber) || null}
                  getOptionLabel={(option) => option.partNumber}
                  isOptionEqualToValue={(option, value) => option.id === value.id}
                  onChange={(_, newVal) => {
                    const nextPart = newVal?.partNumber ?? '';
                    setSelectedPartNumber(nextPart);
                    // Clear previous values before loading new ones
                    setProjectDetails(null);
                    setLookupError(null);
                    setValue('projectId', '');
                    setValue('taskCode', '');
                    setValue('departmentCategory', '');
                    setLastAutoScheduledEmployee(null);
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Part Number *"
                      size="small"
                      placeholder="Select part number..."
                      error={!!errors.projectId || !!lookupError}
                      helperText={
                        lookupError ||
                        errors.projectId?.message ||
                        'Select the parent project by Part Number'
                      }
                      slotProps={{
                        ...params.slotProps,
                        inputLabel: { shrink: true },
                        input: {
                          ...params.slotProps.input,
                          endAdornment: (
                            <>
                              {projectsLoading || detailsLoading ? (
                                <CircularProgress color="inherit" size={14} />
                              ) : null}
                              {params.slotProps.input.endAdornment}
                            </>
                          ),
                        },
                      }}
                    />
                  )}
                />
              </Grid>

              {/* Project Name (Read Only) */}
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Project Name (Read Only)"
                  value={projectDetails?.projectName ?? ''}
                  fullWidth
                  size="small"
                  disabled
                  slotProps={{ inputLabel: { shrink: true } }}
                  placeholder="Associated project name"
                />
              </Grid>

              {/* Read Only Details */}
              {projectDetails && (
                <>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Package Name (Read Only)"
                      value={projectDetails?.packageName ?? ''}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Part Name (Read Only)"
                      value={projectDetails?.partName ?? ''}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      label="Client (Read Only)"
                      value={projectDetails?.clientName ?? ''}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Assigned To (Read Only)"
                      value={projectDetails?.projectManager ?? 'Unassigned'}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Part Priority (Read Only)"
                      value={projectDetails?.priority ?? ''}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Project Status (Read Only)"
                      value={projectDetails?.status ?? ''}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Task Code (Auto-generated)"
                      value={watch('taskCode') ?? ''}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: { style: { fontFamily: 'monospace', fontWeight: 600 } }
                      }}
                      helperText="Generated from Part Number & sequence suffix"
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Part Estimated Hours (Read Only)"
                      value={partEstimatedHours !== null ? `${partEstimatedHours} hrs` : '—'}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Remaining Hours Budget (Read Only)"
                      value={
                        remainingPartHours !== null
                          ? `${remainingPartHours} hrs (${otherTasksAllocatedHours} hrs used)`
                          : '—'
                      }
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Part Start Date (Read Only)"
                      value={projectPlannedStartDate ?? '—'}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      label="Part End Date (Read Only)"
                      value={projectPlannedEndDate ?? '—'}
                      fullWidth
                      size="small"
                      disabled
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Grid>
                </>
              )}

              {/* Title — Searchable Task Title Library Dropdown */}
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="title"
                  control={control}
                  render={({ field }) => (
                    <TaskTitleDropdown
                      value={field.value}
                      onChange={(title, description) => {
                        field.onChange(title);
                        if (description) {
                          setValue('description', description, { shouldValidate: true });
                        }
                      }}
                      error={!!errors.title}
                      helperText={errors.title?.message}
                    />
                  )}
                />
              </Grid>

              {/* Description */}
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="description"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Description"
                      placeholder="Describe the deliverables, revision notes, or special requirements..."
                      multiline
                      rows={3}
                      fullWidth
                      size="small"
                      error={!!errors.description}
                      helperText={errors.description?.message}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  )}
                />
              </Grid>
            </Grid>

            {/* SCOPE & CLASSIFICATION */}
            <Box sx={{ mt: 3 }}>
              <SectionLabel label="Scope & Classification" />
            </Box>
            <Grid container spacing={3}>
              {/* Department Category */}
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small" error={!!errors.departmentCategory}>
                  <InputLabel shrink>Department Category *</InputLabel>
                  <Controller
                    name="departmentCategory"
                    control={control}
                    render={({ field }) => (
                      <Select {...field} label="Department Category *" displayEmpty notched>
                        <MenuItem value="">— Select Department —</MenuItem>
                        {departments.map((d) => (
                          <MenuItem key={d.id} value={d.code}>
                            {d.code} — {d.name}
                          </MenuItem>
                        ))}
                      </Select>
                    )}
                  />
                  {errors.departmentCategory && (
                    <FormHelperText>{errors.departmentCategory.message}</FormHelperText>
                  )}
                </FormControl>
              </Grid>

              {/* Team */}
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small" error={!!errors.teamId}>
                  <InputLabel shrink>Team *</InputLabel>
                  <Controller
                    name="teamId"
                    control={control}
                    render={({ field }) => (
                      <Select {...field} label="Team *" displayEmpty notched>
                        <MenuItem value="">— Select Team —</MenuItem>
                         {displayTeams.map((t) => (
                          <MenuItem key={t.id} value={t.id}>
                            {t.team_name}
                          </MenuItem>
                        ))}
                      </Select>
                    )}
                  />
                  {errors.teamId && (
                    <FormHelperText>{errors.teamId.message}</FormHelperText>
                  )}
                </FormControl>
              </Grid>

              {/* Status */}
              <Grid size={{ xs: 12, sm: 4 }}>
                <FormControl fullWidth size="small">
                  <InputLabel shrink>Status</InputLabel>
                  <Controller
                    name="status"
                    control={control}
                    render={({ field }) => (
                      <Select {...field} label="Status" notched>
                        {STATUS_OPTIONS.map((s) => (
                          <MenuItem key={s.value} value={s.value}>
                            {s.label}
                          </MenuItem>
                        ))}
                      </Select>
                    )}
                  />
                </FormControl>
              </Grid>

              {/* Priority */}
              <Grid size={{ xs: 12, sm: 4 }}>
                <FormControl fullWidth size="small">
                  <InputLabel shrink>Priority</InputLabel>
                  <Controller
                    name="priority"
                    control={control}
                    render={({ field }) => (
                      <Select {...field} label="Priority" notched>
                        {PRIORITY_OPTIONS.map((p) => (
                          <MenuItem key={p.value} value={p.value}>
                            {p.label}
                          </MenuItem>
                        ))}
                      </Select>
                    )}
                  />
                </FormControl>
              </Grid>

              {/* Estimated Hours */}
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="estimatedHours"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      value={field.value ?? ''}
                      onChange={(e) => field.onChange(e.target.value)}
                      label="Estimated Hours"
                      placeholder="e.g. 8"
                      type="number"
                      fullWidth
                      size="small"
                      error={!!errors.estimatedHours}
                      helperText={
                        errors.estimatedHours?.message ||
                        (partEstimatedHours !== null
                          ? `Part Budget: ${partEstimatedHours}h total | ${remainingPartHours}h remaining`
                          : undefined)
                      }
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: { min: 0, max: remainingPartHours ?? undefined, step: 0.5 },
                      }}
                    />
                  )}
                />
              </Grid>

              {/* Assigned To */}
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" sx={{ mb: 0.5, display: 'block', fontWeight: 600 }}>
                  Assigned To
                </Typography>
                <Controller
                  name="assignedEmployeeId"
                  control={control}
                  render={({ field: { onChange, value } }) => {
                    const selectedEmployee = activeEmployees.find((e) => e.id === value) || null;
                    return (
                      <Autocomplete
                        options={sortedEmployees}
                        getOptionLabel={(option) =>
                          typeof option === 'string'
                            ? option
                            : option.displayName
                            ? `${option.displayName} (${option.employeeCode})`
                            : option.employeeCode || ''
                        }
                        isOptionEqualToValue={(option, val) => option.id === val?.id}
                        value={selectedEmployee}
                        onChange={(_, newValue) => {
                          onChange(newValue ? newValue.id : '');
                        }}
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            size="small"
                            placeholder="Search & Select Employee by Name or Code..."
                            error={!!errors.assignedEmployeeId}
                            helperText={errors.assignedEmployeeId?.message}
                          />
                        )}
                        noOptionsText="No employees found"
                      />
                    );
                  }}
                />
              </Grid>
            </Grid>

            {/* DATES */}
            <Box sx={{ mt: 3 }}>
              <SectionLabel label="Dates" />
            </Box>
            <Grid container spacing={3}>
              {/* Planned Start Date */}
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="plannedStartDate"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      type="date"
                      label="Planned Start Date"
                      fullWidth
                      size="small"
                      error={!!errors.plannedStartDate}
                      helperText={
                        errors.plannedStartDate?.message ??
                        (projectPlannedStartDate || projectPlannedEndDate
                          ? `${projectPlannedStartDate ? `Min: ${projectPlannedStartDate}` : ''}${projectPlannedStartDate && projectPlannedEndDate ? ' | ' : ''}${projectPlannedEndDate ? `Max: ${projectPlannedEndDate}` : ''}`
                          : undefined)
                      }
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: {
                          min: minStartDate,
                          max: projectPlannedEndDate ?? undefined,
                        },
                      }}
                    />
                  )}
                />
              </Grid>

              {/* Planned End Date */}
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="plannedEndDate"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      type="date"
                      label="Planned End Date"
                      fullWidth
                      size="small"
                      error={!!errors.plannedEndDate}
                      helperText={errors.plannedEndDate?.message ?? (projectPlannedEndDate ? `Max: ${projectPlannedEndDate}` : undefined)}
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: {
                          min: !isEditMode ? (plannedStartDate || minStartDate) : (plannedStartDate || projectPlannedStartDate || undefined),
                          max: projectPlannedEndDate ?? undefined,
                        },
                      }}
                    />
                  )}
                />
              </Grid>

              {/* Planned Delivery Date */}
              <Grid size={{ xs: 12, sm: 4 }}>
                <Controller
                  name="plannedDeliveryDate"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      type="date"
                      label="Planned Delivery Date"
                      fullWidth
                      size="small"
                      error={!!errors.plannedDeliveryDate}
                      helperText={errors.plannedDeliveryDate?.message}
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: {
                          min: minStartDate,
                          max: projectPlannedEndDate ?? undefined,
                        },
                      }}
                    />
                  )}
                />
              </Grid>

              {/* Live Capacity Info Text */}
              {plannedStartDate && plannedEndDate && (
                <Grid size={{ xs: 12 }}>
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: isCapacityExceeded ? 'error.main' : 'success.main',
                    }}
                  >
                    {usingEmployeeCapacity
                      ? bookedHoursForRange > 0
                        ? `Available Capacity for ${selectedAssigneeName}: ${availableCapacity} Hours (${calendarCapacityForRange}h calendar - ${bookedHoursForRange}h booked @ ${effectiveDailyHours}h/day) | Estimated Effort: ${estimatedHours || 0} Hours`
                        : `Available Capacity for ${selectedAssigneeName}: ${availableCapacity} Hours (${effectiveDailyHours}h/day) | Estimated Effort: ${estimatedHours || 0} Hours`
                      : `Available Capacity: ${availableCapacity} Hours${effectiveDailyHours ? ` (${effectiveDailyHours}h/day)` : ''} | Estimated Effort: ${estimatedHours || 0} Hours`}
                  </Typography>
                </Grid>
              )}

              {autoScheduledMsg && (
                <Grid size={{ xs: 12 }}>
                  <Typography
                    variant="body2"
                    color="primary"
                    sx={{ fontWeight: 500 }}
                  >
                    ℹ️ {autoScheduledMsg}
                  </Typography>
                </Grid>
              )}
            </Grid>

            {/* REMARKS */}
            <Box sx={{ mt: 3 }}>
              <SectionLabel label="Remarks" />
            </Box>
            <Grid container spacing={3}>
              <Grid size={{ xs: 12 }}>
                <Controller
                  name="remarks"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Remarks"
                      placeholder="Any additional notes, client instructions, or reference information..."
                      multiline
                      rows={3}
                      fullWidth
                      size="small"
                      error={!!errors.remarks}
                      helperText={errors.remarks?.message}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  )}
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            type="submit"
            variant="contained"
            color="primary"
            startIcon={isSubmitting ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
            disabled={isSubmitting || isCapacityExceeded || isPartBudgetExceeded}
          >
            {isSubmitting ? (isEditMode ? 'Saving...' : 'Creating...') : (isEditMode ? 'Save Changes' : 'Create Task')}
          </Button>
          <Button variant="outlined" color="secondary" onClick={() => navigate('/tasks')} disabled={isSubmitting}>
            Cancel
          </Button>
        </Box>
      </form>
    </Box>
  );
};

export default CreateTaskPage;
