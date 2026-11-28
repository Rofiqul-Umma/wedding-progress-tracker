import type {
  ManagedUser,
  UserDirectorySummary,
  UserRole,
  UserStatus,
} from '../../domain/entities/user.js';

export type GuardFailureReason =
  | 'cannot_demote_self'
  | 'cannot_disable_self'
  | 'cannot_delete_self'
  | 'last_admin';

export type GuardResult = { ok: true } | { ok: false; reason: GuardFailureReason };

/** Count users who currently hold both `role === 'admin'` and `status === 'active'`. */
export function countActiveAdmins(
  users: ReadonlyArray<Pick<ManagedUser, 'role' | 'status'>>,
): number {
  let count = 0;
  for (const u of users) {
    if (u.role === 'admin' && u.status === 'active') count += 1;
  }
  return count;
}

/** Enforce self-demotion and last-active-admin protection before changing a role. */
export function canChangeRole(
  actorUid: string,
  target: Pick<ManagedUser, 'uid' | 'role' | 'status'>,
  nextRole: UserRole,
  users: ReadonlyArray<Pick<ManagedUser, 'role' | 'status'>>,
): GuardResult {
  if (target.role === nextRole) return { ok: true };
  if (target.uid === actorUid && nextRole !== 'admin') {
    return { ok: false, reason: 'cannot_demote_self' };
  }
  if (target.role === 'admin' && target.status === 'active' && nextRole !== 'admin') {
    if (countActiveAdmins(users) <= 1) {
      return { ok: false, reason: 'last_admin' };
    }
  }
  return { ok: true };
}

/** Enforce self-suspension and last-active-admin protection before changing status. */
export function canChangeStatus(
  actorUid: string,
  target: Pick<ManagedUser, 'uid' | 'role' | 'status'>,
  nextStatus: UserStatus,
  users: ReadonlyArray<Pick<ManagedUser, 'role' | 'status'>>,
): GuardResult {
  if (target.status === nextStatus) return { ok: true };
  if (target.uid === actorUid && nextStatus !== 'active') {
    return { ok: false, reason: 'cannot_disable_self' };
  }
  if (target.role === 'admin' && target.status === 'active' && nextStatus !== 'active') {
    if (countActiveAdmins(users) <= 1) {
      return { ok: false, reason: 'last_admin' };
    }
  }
  return { ok: true };
}

/** Enforce self-deletion and last-active-admin protection before deleting a user. */
export function canDeleteUser(
  actorUid: string,
  target: Pick<ManagedUser, 'uid' | 'role' | 'status'>,
  users: ReadonlyArray<Pick<ManagedUser, 'role' | 'status'>>,
): GuardResult {
  if (target.uid === actorUid) {
    return { ok: false, reason: 'cannot_delete_self' };
  }
  if (target.role === 'admin' && target.status === 'active' && countActiveAdmins(users) <= 1) {
    return { ok: false, reason: 'last_admin' };
  }
  return { ok: true };
}

/** Compute directory KPI totals from a list of user profiles. */
export function summarizeUsers(
  users: ReadonlyArray<Pick<ManagedUser, 'role' | 'status'>>,
): UserDirectorySummary {
  const summary: UserDirectorySummary = {
    total: users.length,
    pending: 0,
    active: 0,
    disabled: 0,
    rejected: 0,
    admins: 0,
  };
  for (const user of users) {
    if (user.status === 'pending') summary.pending += 1;
    else if (user.status === 'active') summary.active += 1;
    else if (user.status === 'disabled') summary.disabled += 1;
    else if (user.status === 'rejected') summary.rejected += 1;
    if (user.role === 'admin') summary.admins += 1;
  }
  return summary;
}

/** Filter and sort directory users (pending first within newest-first, or newest first). */
export function filterUsers(
  users: ReadonlyArray<ManagedUser>,
  filters: { status?: UserStatus | 'all'; role?: UserRole | 'all'; q?: string },
): ManagedUser[] {
  const q = (filters.q ?? '').trim().toLowerCase();
  return users.filter((u) => {
    if (filters.status && filters.status !== 'all' && u.status !== filters.status) {
      return false;
    }
    if (filters.role && filters.role !== 'all' && u.role !== filters.role) {
      return false;
    }
    if (q) {
      const hay = `${u.displayName} ${u.email}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
