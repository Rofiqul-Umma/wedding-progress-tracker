import type {
  AdminAuditEntry,
  ManagedUser,
} from '@domain/entities/user';
import type {
  CreateManagedUserInput,
  ListUsersParams,
  ListUsersResult,
  UpdateManagedUserPatch,
  UserManagementRepository,
} from '@domain/repositories/UserManagementRepository';
import { getCurrentIdToken } from '@infrastructure/firebase/config';

export class AdminApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function authHeaders(extra?: Record<string, string>): Promise<HeadersInit> {
  const token = await getCurrentIdToken();
  if (!token) {
    throw new AdminApiError('unauthenticated', 401, 'Not signed in');
  }
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || body.ok === false) {
    throw new AdminApiError(
      body.error ?? 'request_failed',
      res.status,
      body.error ?? `Request failed (${res.status})`,
    );
  }
  return body;
}

/** REST adapter for the Vercel `/api/admin/*` user management endpoints. */
export class AdminUsersApiRepository implements UserManagementRepository {
  async listUsers(params?: ListUsersParams): Promise<ListUsersResult> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.role && params.role !== 'all') qs.set('role', params.role);
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/admin/users${suffix}`, {
      headers: await authHeaders(),
    });
    const data = await parseJsonOrThrow<{
      users: ManagedUser[];
      summary: ListUsersResult['summary'];
    }>(res);
    return { users: data.users, summary: data.summary };
  }

  async createUser(input: CreateManagedUserInput): Promise<ManagedUser> {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: await authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const data = await parseJsonOrThrow<{ user: ManagedUser }>(res);
    return data.user;
  }

  async updateUser(uid: string, patch: UpdateManagedUserPatch): Promise<ManagedUser> {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
      method: 'PATCH',
      headers: await authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    });
    const data = await parseJsonOrThrow<{ user: ManagedUser }>(res);
    return data.user;
  }

  async deleteUser(uid: string, options?: { purgePlan?: boolean }): Promise<void> {
    const suffix = options?.purgePlan ? '?purgePlan=true' : '';
    const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}${suffix}`, {
      method: 'DELETE',
      headers: await authHeaders(),
    });
    await parseJsonOrThrow<{ ok: boolean }>(res);
  }

  async sendPasswordReset(uid: string): Promise<void> {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/reset-password`, {
      method: 'POST',
      headers: await authHeaders(),
    });
    await parseJsonOrThrow<{ ok: boolean }>(res);
  }

  async listAuditLogs(limit = 100): Promise<AdminAuditEntry[]> {
    const res = await fetch(`/api/admin/audit-logs?limit=${limit}`, {
      headers: await authHeaders(),
    });
    const data = await parseJsonOrThrow<{ logs: AdminAuditEntry[] }>(res);
    return data.logs;
  }
}
