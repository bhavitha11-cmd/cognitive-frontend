import React, { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { MainLayout } from '../layouts/MainLayout';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DashboardSkeleton, TableSkeleton, FormSkeleton } from '../components/LoadingSkeleton';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { useAuthStore } from '../store/useAuthStore';

const HRIndexRedirect: React.FC = () => {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin());

  if (isSuperAdmin || hasPermission('employees', 'view')) {
    return <Navigate to="/hr/employees" replace />;
  }
  if (hasPermission('roles', 'view')) {
    return <Navigate to="/hr/roles" replace />;
  }
  if (hasPermission('departments', 'view')) {
    return <Navigate to="/hr/departments" replace />;
  }
  if (hasPermission('teams', 'view')) {
    return <Navigate to="/hr/teams" replace />;
  }
  if (hasPermission('org_chart', 'view')) {
    return <Navigate to="/hr/organization-chart" replace />;
  }
  if (hasPermission('audit_logs', 'view')) {
    return <Navigate to="/hr/audit-logs" replace />;
  }
  return <Navigate to="/hr/employees" replace />;
};

// Reusable Lazy Loading Wrapper
const lazyLoad = (
  importFunc: () => Promise<{ default: React.ComponentType<any> }>,
  fallbackType: 'dashboard' | 'table' | 'form' = 'dashboard'
) => {
  const LazyComponent = lazy(importFunc);

  let fallback = <DashboardSkeleton />;
  if (fallbackType === 'table') fallback = <TableSkeleton />;
  if (fallbackType === 'form') fallback = <FormSkeleton />;

  return (
    <ErrorBoundary>
      <Suspense fallback={fallback}>
        <LazyComponent />
      </Suspense>
    </ErrorBoundary>
  );
};

export const router = createBrowserRouter([
  {
    path: '/login',
    element: lazyLoad(() => import('../modules/auth/pages/LoginPage'), 'form'),
  },
  {
    path: '/change-password',
    element: (
      <ProtectedRoute>
        {lazyLoad(() => import('../modules/auth/pages/ForceChangePasswordPage'), 'form')}
      </ProtectedRoute>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <MainLayout />
      </ProtectedRoute>
    ),
    errorElement: <ErrorBoundary />,
    children: [
      {
        path: '',
        element: <Navigate to="/dashboard/private" replace />,
      },
      {
        path: 'dashboard',
        children: [
          {
            path: '',
            element: <Navigate to="/dashboard/private" replace />,
          },
          {
            path: 'private',
            element: lazyLoad(() => import('../modules/dashboard/pages/PrivateDashboard'), 'dashboard'),
          },
          {
            path: 'advanced',
            element: lazyLoad(() => import('../modules/dashboard/pages/AdvancedDashboard'), 'dashboard'),
          },
          {
            path: 'executive',
            element: (
              <ProtectedRoute module="Analytics" action="view">
                {lazyLoad(() => import('../modules/dashboard/pages/ExecutiveDashboard'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'project/:id',
            element: lazyLoad(() => import('../modules/dashboard/pages/ProjectDashboard'), 'dashboard'),
          },
          {
            path: 'team-leader',
            element: (
              <ProtectedRoute module="Dashboard" action="view">
                {lazyLoad(() => import('../modules/dashboard/pages/TeamLeaderDashboard'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'employee',
            element: (
              <ProtectedRoute module="Dashboard" action="view">
                {lazyLoad(() => import('../modules/dashboard/pages/EmployeeDashboard'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'employee-performance',
            element: (
              <ProtectedRoute module="HR" action="view">
                {lazyLoad(() => import('../modules/dashboard/pages/EmployeePerformanceDashboard'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'employee-load',
            element: (
              <ProtectedRoute module="Dashboard" action="view">
                {lazyLoad(() => import('../modules/dashboard/pages/EmployeeLoadPage'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
        ],
      },
      // Clients
      {
        path: 'clients',
        element: <ProtectedRoute module="Clients" action="view" />,
        children: [
          {
            path: '',
            element: lazyLoad(() => import('../modules/clients/pages/ClientListPage'), 'table'),
          },
          {
            path: 'create',
            element: <Navigate to="/clients" replace />,
          },
        ],
      },
      // Projects
      {
        path: 'projects',
        children: [
          {
            path: '',
            element: lazyLoad(() => import('../modules/projects/pages/ProjectListPage'), 'table'),
          },
          {
            path: 'create',
            element: (
              <ProtectedRoute module="Projects" action="create">
                {lazyLoad(() => import('../modules/projects/pages/CreateProjectPage'), 'form')}
              </ProtectedRoute>
            ),
          },
          {
            path: ':id',
            element: lazyLoad(() => import('../modules/projects/pages/ProjectDetailPage'), 'dashboard'),
          },
          {
            path: 'reviews/:id',
            element: lazyLoad(() => import('../modules/projects/pages/ScheduleReviewPage'), 'form'),
          },
        ],
      },
      // Parts
      {
        path: 'parts',
        children: [
          {
            path: '',
            element: lazyLoad(() => import('../modules/projects/pages/PartListPage'), 'table'),
          },
          {
            path: ':id',
            element: lazyLoad(() => import('../modules/projects/pages/PartDetailPage'), 'dashboard'),
          },
        ],
      },
      // Tasks
      {
        path: 'tasks',
        children: [
          {
            path: '',
            element: lazyLoad(() => import('../modules/tasks/pages/TaskListPage'), 'table'),
          },
          {
            path: 'create',
            element: (
              <ProtectedRoute module="Tasks" action="create">
                {lazyLoad(() => import('../modules/tasks/pages/CreateTaskPage'), 'form')}
              </ProtectedRoute>
            ),
          },
          {
            path: ':id/edit',
            element: lazyLoad(() => import('../modules/tasks/pages/CreateTaskPage'), 'form'),
          },
        ],
      },
      // Planning — Phase 3 (Gantt, Capacity)
      {
        path: 'planning',
        children: [
          {
            path: 'projects/:id/timeline',
            element: lazyLoad(() => import('../modules/planning/pages/ProjectTimelinePage'), 'dashboard'),
          },
          {
            path: 'capacity',
            element: lazyLoad(() => import('../modules/planning/pages/CapacityPlanningPage'), 'dashboard'),
          },
        ],
      },
      // Timesheets — Phase 2
      {
        path: 'timesheets',
        children: [
          {
            path: '',
            element: lazyLoad(() => import('../modules/timesheets/pages/TimesheetListPage'), 'table'),
          },
          {
            path: 'active',
            element: lazyLoad(() => import('../modules/timesheets/pages/WorkCenterPage'), 'dashboard'),
          },
          {
            path: 'weekly',
            element: lazyLoad(() => import('../modules/timesheets/pages/WeeklyTimesheetPage'), 'table'),
          },
          {
            path: 'create',
            element: lazyLoad(() => import('../modules/timesheets/pages/LogTimePage'), 'form'),
          },
          {
            path: 'leave',
            element: lazyLoad(() => import('../modules/timesheets/pages/LeaveRequestPage'), 'table'),
          },
          {
            path: 'leave-approval',
            element: (
              <ProtectedRoute module="Leave" action="edit">
                {lazyLoad(() => import('../modules/timesheets/pages/LeaveApprovalPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'attendance',
            element: (
              <ProtectedRoute module="Attendance" action="view">
                {lazyLoad(() => import('../modules/timesheets/pages/AttendancePage'), 'table')}
              </ProtectedRoute>
            ),
          },
        ],
      },
      // HR
      {
        path: 'hr',
        element: <ProtectedRoute module="HR" action="view" />,
        children: [
          {
            path: '',
            element: <HRIndexRedirect />,
          },
          {
            path: 'employees',
            element: <ProtectedRoute module="employees" action="view" />,
            children: [
              {
                path: '',
                element: lazyLoad(() => import('../modules/hr/pages/EmployeeListPage'), 'table'),
              },
              {
                path: ':id',
                element: lazyLoad(() => import('../modules/hr/pages/EmployeeProfilePage'), 'dashboard'),
              },
            ],
          },
          {
            path: 'roles',
            element: (
              <ProtectedRoute module="roles" action="view">
                {lazyLoad(() => import('../modules/hr/pages/RoleListPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'departments',
            element: (
              <ProtectedRoute module="departments" action="view">
                {lazyLoad(() => import('../modules/hr/pages/DepartmentListPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'teams',
            element: (
              <ProtectedRoute module="teams" action="view">
                {lazyLoad(() => import('../modules/hr/pages/TeamListPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'organization-chart',
            element: (
              <ProtectedRoute module="org_chart" action="view">
                {lazyLoad(() => import('../modules/hr/pages/OrganizationChartPage'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'offboarding',
            element: (
              <ProtectedRoute module="offboarding" action="view">
                {lazyLoad(() => import('../modules/hr/pages/OffboardingWizard'), 'form')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'audit-logs',
            element: (
              <ProtectedRoute module="audit_logs" action="view">
                {lazyLoad(() => import('../modules/hr/pages/AuditLogPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'designations',
            element: (
              <ProtectedRoute module="departments" action="view">
                {lazyLoad(() => import('../modules/hr/pages/DesignationListPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'attendance-settings',
            element: (
              <ProtectedRoute module="attendance_settings" action="view">
                {lazyLoad(() => import('../modules/hr/pages/AttendanceSettingsPage'), 'form')}
              </ProtectedRoute>
            ),
          },
        ],
      },
      {
        path: 'reports',
        element: (
          <ProtectedRoute module="Reports" action="view">
            {lazyLoad(() => import('../modules/reports/pages/ReportsPage'), 'dashboard')}
          </ProtectedRoute>
        ),
      },
      {
        path: 'calendar',
        element: lazyLoad(() => import('../modules/calendar/pages/CalendarPage'), 'dashboard'),
      },
      // Master Data
      {
        path: 'master-data',
        children: [
          {
            path: '',
            element: <Navigate to="/master-data/task-templates" replace />,
          },
          {
            path: 'task-templates',
            element: (
              <ProtectedRoute module="TaskTemplate" action="view">
                {lazyLoad(() => import('../modules/master-data/pages/TaskTemplateListPage'), 'table')}
              </ProtectedRoute>
            ),
          },
        ],
      },
      // Tickets
      {
        path: 'tickets',
        children: [
          {
            path: '',
            element: <Navigate to="/tickets/my" replace />,
          },
          {
            path: 'my',
            element: (
              <ProtectedRoute module="my_tickets" action="view">
                {lazyLoad(() => import('../modules/tickets/pages/MyTicketsPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'raise',
            element: (
              <ProtectedRoute module="raise_ticket" action="view">
                {lazyLoad(() => import('../modules/tickets/pages/RaiseTicketPage'), 'form')}
              </ProtectedRoute>
            ),
          },
          {
            path: 'support',
            element: (
              <ProtectedRoute module="category_tickets" action="view">
                {lazyLoad(() => import('../modules/tickets/pages/CategoryTicketsPage'), 'table')}
              </ProtectedRoute>
            ),
          },
          {
            path: ':id',
            element: (
              <ProtectedRoute module="my_tickets" action="view">
                {lazyLoad(() => import('../modules/tickets/pages/TicketDetailPage'), 'dashboard')}
              </ProtectedRoute>
            ),
          },
        ],
      },
      // Settings
      {
        path: 'settings',
        element: (
          <ProtectedRoute module="Settings" action="view">
            {lazyLoad(() => import('../modules/settings/pages/SettingsPage'), 'form')}
          </ProtectedRoute>
        ),
      },
      // Profile & Security Settings
      {
        path: 'profile',
        element: lazyLoad(() => import('../modules/auth/pages/UserProfilePage'), 'form'),
      },
      // ── Biometric Module (isolated, additive) ────────────────────────────────
      {
        path: 'biometric',
        children: [
          {
            path: '',
            element: <Navigate to="/biometric/settings/devices" replace />,
          },
          // Biometric Settings
          {
            path: 'settings',
            children: [
              {
                path: 'devices',
                element: (
                  <ProtectedRoute module="biometric_devices" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/settings/BiometricDevicesPage'), 'table')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'connections',
                element: (
                  <ProtectedRoute module="biometric_connections" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/settings/ConnectionProfilesPage'), 'form')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'mapping',
                element: (
                  <ProtectedRoute module="biometric_mapping" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/settings/EmployeeMappingPage'), 'table')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'sync-config',
                element: (
                  <ProtectedRoute module="biometric_sync_config" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/settings/SyncConfigPage'), 'form')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'test',
                element: (
                  <ProtectedRoute module="biometric_test" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/settings/ConnectionTestPage'), 'form')}
                  </ProtectedRoute>
                ),
              },
            ],
          },
          // Biometric Attendance
          {
            path: 'attendance',
            children: [
              {
                path: 'logs',
                element: (
                  <ProtectedRoute module="biometric_logs" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/attendance/BiometricLogsPage'), 'table')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'live',
                element: (
                  <ProtectedRoute module="biometric_live" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/attendance/LiveAttendancePage'), 'dashboard')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'sync-history',
                element: (
                  <ProtectedRoute module="biometric_sync_history" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/attendance/SyncHistoryPage'), 'table')}
                  </ProtectedRoute>
                ),
              },
              {
                path: 'health',
                element: (
                  <ProtectedRoute module="biometric_device_health" action="view">
                    {lazyLoad(() => import('../modules/biometric/pages/attendance/DeviceHealthPage'), 'dashboard')}
                  </ProtectedRoute>
                ),
              },
            ],
          },
        ],
      },
      {
        path: '*',
        element: <Navigate to="/dashboard/private" replace />,
      },
    ],
  },
]);
