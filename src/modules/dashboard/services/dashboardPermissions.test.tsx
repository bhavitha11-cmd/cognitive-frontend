import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useAuthStore, type ModulePermissionDetail } from '../../../store/useAuthStore';
import {
  useCanViewAnalytics,
  useCanViewExecutive,
  useCanViewTeamLeader,
  useCanViewTaskDeadlines,
} from './dashboardService';
import { ProtectedRoute } from '../../../components/ProtectedRoute';

const makeFeature = (feature_key: string, view_scope: string = 'ALL') => ({
  feature_key,
  feature_name: feature_key,
  module_key: 'dashboard',
  module_name: 'Dashboard',
  route: null,
  menu_visible: true,
  view_scope,
  create_scope: 'NONE',
  update_scope: 'NONE',
  delete_scope: 'NONE',
});

const setRoleFeatures = (
  features: Array<{ key: string; module_key?: string; view_scope?: string }>,
  opts?: { roleCodes?: string[]; isSuperAdminFlag?: boolean; dataAccessLevel?: 'FULL' | 'MANAGED' | 'TEAM' | 'SELF' }
) => {
  const byMod = new Map<string, ModulePermissionDetail>();
  for (const f of features) {
    const modKey = f.module_key ?? 'dashboard';
    if (!byMod.has(modKey)) {
      byMod.set(modKey, {
        module_key: modKey,
        module_name: modKey,
        icon: null,
        display_order: 1,
        features: [],
      });
    }
    byMod.get(modKey)!.features.push({
      ...makeFeature(f.key, f.view_scope ?? 'ALL'),
      module_key: modKey,
      module_name: modKey,
    });
  }

  localStorage.setItem('cognitive_token', 'test-token');
  useAuthStore.setState({
    token: 'test-token',
    isAuthenticated: true,
    mustChangePassword: false,
    roleCodes: opts?.roleCodes ?? ['MANAGER'],
    isSuperAdminFlag: opts?.isSuperAdminFlag ?? false,
    dataAccessLevel: opts?.dataAccessLevel ?? 'FULL',
    permissions: [],
    modulePermissions: Array.from(byMod.values()),
  });
};

describe('Dashboard feature-key permissions', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      token: null,
      user: null,
      roles: [],
      roleCodes: [],
      permissions: [],
      modulePermissions: [],
      dataAccessLevel: 'SELF',
      isSuperAdminFlag: false,
      isAuthenticated: false,
      mustChangePassword: false,
    });
  });

  it('grants useCanViewAnalytics for private_dashboard without legacy Analytics permission', () => {
    setRoleFeatures([{ key: 'private_dashboard' }], { roleCodes: ['MANAGER'], dataAccessLevel: 'FULL' });

    const { result: analytics } = renderHook(() => useCanViewAnalytics());
    const { result: exec } = renderHook(() => useCanViewExecutive());
    const { result: tl } = renderHook(() => useCanViewTeamLeader());

    expect(analytics.current).toBe(true);
    expect(exec.current).toBe(false);
    expect(tl.current).toBe(false);
  });

  it('grants useCanViewExecutive for executive_dashboard without advanced_dashboard', () => {
    setRoleFeatures([{ key: 'executive_dashboard' }], { roleCodes: ['DIRECTOR'], dataAccessLevel: 'FULL' });

    const { result: analytics } = renderHook(() => useCanViewAnalytics());
    const { result: exec } = renderHook(() => useCanViewExecutive());

    expect(analytics.current).toBe(true);
    expect(exec.current).toBe(true);
  });

  it('grants useCanViewTeamLeader and deadlines for team_leader_dashboard without my_dashboard', () => {
    setRoleFeatures([{ key: 'team_leader_dashboard' }], { roleCodes: ['TEAM_LEAD'], dataAccessLevel: 'TEAM' });

    const { result: tl } = renderHook(() => useCanViewTeamLeader());
    const { result: deadlines } = renderHook(() => useCanViewTaskDeadlines());
    const { result: analytics } = renderHook(() => useCanViewAnalytics());

    expect(tl.current).toBe(true);
    expect(deadlines.current).toBe(true);
    expect(analytics.current).toBe(false);
  });

  it('denies analytics hooks for my_dashboard-only role even with dataAccessLevel=FULL', () => {
    setRoleFeatures([{ key: 'my_dashboard' }], { roleCodes: ['CUSTOM_FULL'], dataAccessLevel: 'FULL' });

    const { result: analytics } = renderHook(() => useCanViewAnalytics());
    const { result: exec } = renderHook(() => useCanViewExecutive());
    const { result: tl } = renderHook(() => useCanViewTeamLeader());

    expect(analytics.current).toBe(false);
    expect(exec.current).toBe(false);
    expect(tl.current).toBe(false);
  });

  it('grants all dashboard hooks when isSuperAdminFlag is true even for non-standard role_code', () => {
    setRoleFeatures([], { roleCodes: ['OWNER_CUSTOM'], isSuperAdminFlag: true });

    const { result: analytics } = renderHook(() => useCanViewAnalytics());
    const { result: exec } = renderHook(() => useCanViewExecutive());
    const { result: tl } = renderHook(() => useCanViewTeamLeader());

    expect(analytics.current).toBe(true);
    expect(exec.current).toBe(true);
    expect(tl.current).toBe(true);
  });

  it('ProtectedRoute accepts array of feature keys and allows matching dashboard feature', () => {
    setRoleFeatures([{ key: 'executive_dashboard' }], { roleCodes: ['EXEC'] });

    render(
      <MemoryRouter>
        <ProtectedRoute module={['executive_dashboard', 'Analytics']} action="view">
          <div>Executive Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText('Executive Content')).toBeInTheDocument();
  });

  it('ProtectedRoute blocks user lacking any of the requested dashboard features', () => {
    setRoleFeatures([{ key: 'my_dashboard' }], { roleCodes: ['ENGINEER'] });

    render(
      <MemoryRouter>
        <ProtectedRoute module={['executive_dashboard', 'Analytics']} action="view">
          <div>Executive Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText('Executive Content')).not.toBeInTheDocument();
  });
});
