import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';

vi.mock('../../../utils/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  parseError: (err: any) => err?.message || 'Unknown error',
}));

class MockBroadcastChannel {
  onmessage: ((event: MessageEvent) => void) | null = null;
  postMessage() {}
  close() {}
}
Object.defineProperty(globalThis, 'BroadcastChannel', {
  value: MockBroadcastChannel,
  writable: true,
});

import { WorkCenterPage } from './WorkCenterPage';
import { api } from '../../../utils/api';
import { useAuthStore } from '../../../store/useAuthStore';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  };
};

describe('WorkCenterPage (Data Center) spent & consumed hours', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: {
        firstName: 'Test',
        lastName: 'User',
        email: 'test@example.com',
        employeeId: 'emp-1',
        employeeCode: 'E001',
        username: 'testuser',
      },
      isAuthenticated: true,
    });
  });

  it('includes active running session and paused session hours in Consumed Hours, Remaining, and Spent', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string, config?: any) => {
      if (url === '/work-sessions/active') {
        return {
          data: {
            data: {
              active_session: {
                id: 'sess-running',
                task_id: 'task-104',
                project_id: 'proj-1',
                session_type: 'REGULAR',
                start_time: new Date().toISOString(),
                elapsed_minutes: 88,
                elapsed_seconds: 5309, // 01:28:29 => 1.47h
              },
            },
          },
        };
      }
      if (url === '/work-sessions/my') {
        if (config?.params?.status === 'PAUSED') {
          return {
            data: {
              data: {
                work_sessions: [
                  {
                    id: 'sess-paused',
                    employee_id: 'emp-1',
                    task_id: 'task-105',
                    project_id: 'proj-1',
                    session_type: 'REGULAR',
                    start_time: new Date().toISOString(),
                    duration_minutes: 0,
                    duration_seconds: 45, // 45s
                    status: 'PAUSED',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  },
                ],
                total: 1,
              },
            },
          };
        }
        return { data: { data: { work_sessions: [], total: 0 } } };
      }
      if (url === '/tasks') {
        return {
          data: {
            data: {
              tasks: [
                {
                  id: 'task-104',
                  task_code: '1-004',
                  title: 'PCB Layout',
                  project_id: 'proj-1',
                  project_name: 'cogi-testing-cad',
                  team_id: 'team-1',
                  status: 'IN_PROGRESS',
                  priority: 'MEDIUM',
                  estimated_hours: 6,
                  actual_hours: 0,
                  progress: 0,
                  assignments: [{ id: 'a-1', task_id: 'task-104', employee_id: 'emp-1', assigned_hours: 6, status: 'ASSIGNED' }],
                },
                {
                  id: 'task-105',
                  task_code: '1-005',
                  title: 'Circuit Design',
                  project_id: 'proj-1',
                  project_name: 'cogi-testing-cad',
                  team_id: 'team-1',
                  status: 'IN_PROGRESS',
                  priority: 'MEDIUM',
                  estimated_hours: 4,
                  actual_hours: 1.5,
                  progress: 0,
                  assignments: [{ id: 'a-2', task_id: 'task-105', employee_id: 'emp-1', assigned_hours: 4, status: 'ASSIGNED' }],
                },
              ],
              total: 2,
            },
          },
        };
      }
      if (url === '/attendance/me') {
        return { data: { data: { attendance: { clock_in: '2026-12-05T09:00:00Z' } } } };
      }
      if (url === '/breaks/active') {
        return { data: { data: { active_break: null } } };
      }
      if (url === '/breaks/my') {
        return { data: { data: { break_records: [] } } };
      }
      if (url === '/work-sessions/daily-summary') {
        return { data: { data: { summary: { date: '2026-12-05', total_session_minutes: 0, total_break_minutes: 0, net_work_minutes: 0, session_count: 0 } } } };
      }
      if (url === '/leaves/requests') {
        return { data: { data: { requests: [] } } };
      }
      if (url === '/projects/holidays/list') {
        return { data: { data: { holidays: [] } } };
      }
      if (url === '/calendar/check-working-day') {
        return { data: { data: { is_working_day: true } } };
      }
      if (url === '/analytics/productivity/today') {
        return { data: { data: null } };
      }
      if (url === '/analytics/productivity/timeline') {
        return { data: { data: { events: [] } } };
      }
      if (url === '/analytics/productivity/reasons') {
        return { data: { data: { reasons: [] } } };
      }
      return { data: { data: {} } };
    });

    render(<WorkCenterPage />, { wrapper: createWrapper() });

    await vi.waitFor(() => {
      expect(screen.getAllByText('1h 28m').length).toBe(2); // Consumed Hours + task Spent
    });

    expect(screen.getByText('4h 31m')).toBeInTheDocument(); // Remaining (6h - 1h28m29s = 4h31m31s)
    expect(screen.getByText('1h 30m')).toBeInTheDocument(); // 1.5h logged + 45s paused = 1h 30m 45s -> 1h 30m
  });
});
