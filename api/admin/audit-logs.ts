import { listFirestoreDocs } from '../_lib/firebaseAdmin.js';
import { createDualHandler } from '../_lib/pushFormat.js';
import { jsonResponse, requireAdminAuth } from './_auth.js';
import type { AdminAuditAction, AdminAuditEntry, ManagedUser } from '../../src/domain/entities/user';

function mapAuditDoc(id: string, raw: Record<string, unknown>): AdminAuditEntry {
  return {
    id,
    actorUid: typeof raw.actorUid === 'string' ? raw.actorUid : '',
    actorEmail: typeof raw.actorEmail === 'string' ? raw.actorEmail : '',
    targetUid: typeof raw.targetUid === 'string' ? raw.targetUid : '',
    targetEmail: typeof raw.targetEmail === 'string' ? raw.targetEmail : '',
    action: (typeof raw.action === 'string' ? raw.action : 'user_approved') as AdminAuditAction,
    ...(raw.before && typeof raw.before === 'object'
      ? { before: raw.before as Partial<Pick<ManagedUser, 'role' | 'status'>> }
      : {}),
    ...(raw.after && typeof raw.after === 'object'
      ? { after: raw.after as Partial<Pick<ManagedUser, 'role' | 'status'>> }
      : {}),
    ...(typeof raw.note === 'string' && raw.note ? { note: raw.note } : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

export async function handleAdminAuditLogsRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const auth = await requireAdminAuth(request, fetchImpl);
  if (!auth.ok) return auth.response;

  const { creds, accessToken } = auth.ctx;

  try {
    const url = new URL(request.url);
    const rawLimit = Number(url.searchParams.get('limit') ?? '100');
    const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.floor(rawLimit))) : 100;

    const docs = await listFirestoreDocs(creds, accessToken, 'adminAuditLogs', fetchImpl);
    const logs = docs
      .map((d) => mapAuditDoc(d.id, d.data))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);

    return jsonResponse({ ok: true, logs });
  } catch (err) {
    console.error('[admin/audit-logs]', err);
    return jsonResponse({ ok: false, error: 'Failed to load audit logs' }, 500);
  }
}

export const GET = (request: Request) => handleAdminAuditLogsRequest(request);
export default createDualHandler((request) => handleAdminAuditLogsRequest(request));
