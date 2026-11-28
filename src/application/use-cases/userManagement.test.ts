import { describe, it, expect } from 'vitest';
import type { ManagedUser } from '@domain/entities/user';
import {
  canChangeRole,
  canChangeStatus,
  canDeleteUser,
  countActiveAdmins,
  filterUsers,
  summarizeUsers,
} from './userManagement';

const admin1: ManagedUser = {
  uid: 'admin-1',
  email: 'admin1@evermore.app',
  displayName: 'Admin One',
  role: 'admin',
  status: 'active',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const admin2: ManagedUser = {
  uid: 'admin-2',
  email: 'admin2@evermore.app',
  displayName: 'Admin Two',
  role: 'admin',
  status: 'active',
  createdAt: '2026-10-02T00:00:00.000Z',
  updatedAt: '2026-10-02T00:00:00.000Z',
};

const pendingUser: ManagedUser = {
  uid: 'user-pending',
  email: 'pending@evermore.app',
  displayName: 'Pending Partner',
  role: 'user',
  status: 'pending',
  createdAt: '2026-10-03T00:00:00.000Z',
  updatedAt: '2026-10-03T00:00:00.000Z',
};

const disabledUser: ManagedUser = {
  uid: 'user-disabled',
  email: 'disabled@evermore.app',
  displayName: 'Disabled Partner',
  role: 'user',
  status: 'disabled',
  createdAt: '2026-10-04T00:00:00.000Z',
  updatedAt: '2026-10-04T00:00:00.000Z',
};

describe('userManagement guards & directory helpers', () => {
  it('blocks self-demotion and demoting the last active admin', () => {
    expect(canChangeRole('admin-1', admin1, 'user', [admin1, admin2])).toEqual({
      ok: false,
      reason: 'cannot_demote_self',
    });

    expect(canChangeRole('admin-2', admin1, 'user', [admin1])).toEqual({
      ok: false,
      reason: 'last_admin',
    });

    expect(canChangeRole('admin-2', admin1, 'user', [admin1, admin2])).toEqual({
      ok: true,
    });
  });

  it('blocks self-suspension and suspending the last active admin', () => {
    expect(canChangeStatus('admin-1', admin1, 'disabled', [admin1, admin2])).toEqual({
      ok: false,
      reason: 'cannot_disable_self',
    });

    expect(canChangeStatus('admin-2', admin1, 'disabled', [admin1])).toEqual({
      ok: false,
      reason: 'last_admin',
    });

    expect(canChangeStatus('admin-1', pendingUser, 'active', [admin1, pendingUser])).toEqual({
      ok: true,
    });
  });

  it('blocks self-deletion and deleting the last active admin', () => {
    expect(canDeleteUser('admin-1', admin1, [admin1, admin2])).toEqual({
      ok: false,
      reason: 'cannot_delete_self',
    });

    expect(canDeleteUser('admin-2', admin1, [admin1])).toEqual({
      ok: false,
      reason: 'last_admin',
    });

    expect(canDeleteUser('admin-1', disabledUser, [admin1, disabledUser])).toEqual({
      ok: true,
    });
  });

  it('counts active admins, summarizes directory KPIs, and filters by status/role/query', () => {
    const users = [admin1, admin2, pendingUser, disabledUser];
    expect(countActiveAdmins(users)).toBe(2);
    expect(summarizeUsers(users)).toEqual({
      total: 4,
      pending: 1,
      active: 2,
      disabled: 1,
      rejected: 0,
      admins: 2,
    });

    expect(filterUsers(users, { status: 'pending' })).toEqual([pendingUser]);
    expect(filterUsers(users, { role: 'admin', q: 'Two' })).toEqual([admin2]);
  });
});
