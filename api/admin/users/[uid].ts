import {
  deleteAuthUser,
  deleteFirestoreDoc,
  listFirestoreDocs,
  purgeUserPlanSpace,
  setFirestoreDoc,
  updateAuthUser,
} from '../../_lib/firebaseAdmin.js';
import { createDualHandler } from '../../_lib/pushFormat.js';
import { jsonResponse, mapUserProfileDoc, requireAdminAuth, writeAuditLog } from '../_auth.js';
import { validateDisplayName } from '../../../src/application/use-cases/authValidation.js';
import { canChangeRole, canChangeStatus, canDeleteUser } from '../../../src/application/use-cases/userManagement.js';
import type { AdminAuditAction, ManagedUser, UserRole, UserStatus } from '../../../src/domain/entities/user';

interface PatchUserBody {
  role?: unknown;
  status?: unknown;
  displayName?: unknown;
  rejectionReason?: unknown;
}

function extractUidFromUrl(requestUrl: string): string | null {
  try {
    const pathname = new URL(requestUrl).pathname;
    const match = pathname.match(/\/api\/admin\/users\/([^/]+)$/);
    const uid = match ? decodeURIComponent(match[1]) : '';
    return /^[A-Za-z0-9_-]{4,128}$/.test(uid) ? uid : null;
  } catch {
    return null;
  }
}

function resolveAuditAction(
  prev: ManagedUser,
  nextRole: UserRole,
  nextStatus: UserStatus,
): AdminAuditAction {
  if (prev.status !== nextStatus) {
    if (nextStatus === 'active') {
      return prev.status === 'disabled' ? 'user_enabled' : 'user_approved';
    }
    if (nextStatus === 'rejected') return 'user_rejected';
    if (nextStatus === 'disabled') return 'user_disabled';
  }
  if (prev.role !== nextRole) return 'role_changed';
  return 'user_approved';
}

export async function handleAdminUserByUidRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'PATCH' && request.method !== 'DELETE') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const targetUid = extractUidFromUrl(request.url);
  if (!targetUid) {
    return jsonResponse({ ok: false, error: 'Invalid user id' }, 400);
  }

  const auth = await requireAdminAuth(request, fetchImpl);
  if (!auth.ok) return auth.response;

  const { creds, accessToken, claims } = auth.ctx;

  try {
    const docs = await listFirestoreDocs(creds, accessToken, 'userProfiles', fetchImpl);
    const allUsers = docs.map((d) => mapUserProfileDoc(d.id, d.data));
    const target = allUsers.find((u) => u.uid === targetUid);
    if (!target) {
      return jsonResponse({ ok: false, error: 'User not found' }, 404);
    }

    if (request.method === 'DELETE') {
      const guard = canDeleteUser(claims.uid, target, allUsers);
      if (!guard.ok) {
        return jsonResponse({ ok: false, error: guard.reason }, 400);
      }

      const purgePlan = new URL(request.url).searchParams.get('purgePlan') === 'true';

      await deleteAuthUser(creds, accessToken, targetUid, fetchImpl);
      await deleteFirestoreDoc(creds, accessToken, `userProfiles/${targetUid}`, fetchImpl);
      if (purgePlan) {
        await purgeUserPlanSpace(creds, accessToken, targetUid, fetchImpl);
      } else {
        const pushDocs = await listFirestoreDocs(
          creds,
          accessToken,
          `users/${targetUid}/pushTokens`,
          fetchImpl,
        );
        await Promise.all(
          pushDocs.map((entry) =>
            deleteFirestoreDoc(
              creds,
              accessToken,
              `users/${targetUid}/pushTokens/${entry.id}`,
              fetchImpl,
            ),
          ),
        );
      }

      await writeAuditLog(
        creds,
        accessToken,
        {
          actorUid: claims.uid,
          actorEmail: claims.email,
          targetUid: target.uid,
          targetEmail: target.email,
          action: 'user_deleted',
          before: { role: target.role, status: target.status },
          note: purgePlan ? 'Plan data purged' : undefined,
        },
        fetchImpl,
      );

      return jsonResponse({ ok: true });
    }

    // PATCH
    let body: PatchUserBody;
    try {
      body = (await request.json()) as PatchUserBody;
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
    }

    if (body.role !== undefined && body.role !== 'admin' && body.role !== 'user') {
      return jsonResponse({ ok: false, error: 'validation_failed' }, 400);
    }
    if (
      body.status !== undefined &&
      body.status !== 'pending' &&
      body.status !== 'active' &&
      body.status !== 'rejected' &&
      body.status !== 'disabled'
    ) {
      return jsonResponse({ ok: false, error: 'validation_failed' }, 400);
    }

    const nextRole: UserRole = body.role ?? target.role;
    const nextStatus: UserStatus = body.status ?? target.status;

    let nextDisplayName = target.displayName;
    if (body.displayName !== undefined) {
      if (typeof body.displayName !== 'string') {
        return jsonResponse({ ok: false, error: 'validation_failed' }, 400);
      }
      const trimmed = body.displayName.trim();
      if (validateDisplayName(trimmed)) {
        return jsonResponse({ ok: false, error: 'validation_failed' }, 400);
      }
      nextDisplayName = trimmed;
    }

    const roleGuard = canChangeRole(claims.uid, target, nextRole, allUsers);
    if (!roleGuard.ok) {
      return jsonResponse({ ok: false, error: roleGuard.reason }, 400);
    }

    const statusGuard = canChangeStatus(claims.uid, target, nextStatus, allUsers);
    if (!statusGuard.ok) {
      return jsonResponse({ ok: false, error: statusGuard.reason }, 400);
    }

    const shouldRevoke =
      nextStatus === 'disabled' ||
      nextStatus === 'rejected' ||
      (target.status === 'active' && nextStatus !== 'active') ||
      (target.role === 'admin' && nextRole !== 'admin');

    await updateAuthUser(
      creds,
      accessToken,
      {
        uid: targetUid,
        ...(nextDisplayName !== target.displayName ? { displayName: nextDisplayName } : {}),
        disabled: nextStatus === 'disabled',
        customClaims: { role: nextRole, status: nextStatus },
        ...(shouldRevoke ? { validSinceSec: Math.floor(Date.now() / 1000) } : {}),
      },
      fetchImpl,
    );

    const now = new Date().toISOString();
    const rejectionReason =
      nextStatus === 'rejected' && typeof body.rejectionReason === 'string'
        ? body.rejectionReason.trim().slice(0, 240)
        : nextStatus === 'rejected'
          ? target.rejectionReason
          : undefined;

    const updatedUser: ManagedUser = {
      ...target,
      displayName: nextDisplayName,
      role: nextRole,
      status: nextStatus,
      updatedAt: now,
      ...(nextStatus === 'active' && target.status !== 'active'
        ? { approvedAt: now, approvedBy: claims.uid }
        : {}),
      ...(rejectionReason ? { rejectionReason } : {}),
    };
    if (nextStatus !== 'rejected') {
      delete updatedUser.rejectionReason;
    }

    try {
      await setFirestoreDoc(
        creds,
        accessToken,
        `userProfiles/${targetUid}`,
        updatedUser as unknown as Record<string, unknown>,
        fetchImpl,
      );
    } catch (firestoreErr) {
      await updateAuthUser(
        creds,
        accessToken,
        {
          uid: targetUid,
          displayName: target.displayName,
          disabled: target.status === 'disabled',
          customClaims: { role: target.role, status: target.status },
        },
        fetchImpl,
      ).catch(() => {});
      throw firestoreErr;
    }

    if (nextStatus === 'disabled' || nextStatus === 'rejected') {
      const pushDocs = await listFirestoreDocs(
        creds,
        accessToken,
        `users/${targetUid}/pushTokens`,
        fetchImpl,
      ).catch(() => []);
      await Promise.all(
        pushDocs.map((entry) =>
          deleteFirestoreDoc(
            creds,
            accessToken,
            `users/${targetUid}/pushTokens/${entry.id}`,
            fetchImpl,
          ).catch(() => {}),
        ),
      );
    }

    if (target.role !== nextRole || target.status !== nextStatus) {
      await writeAuditLog(
        creds,
        accessToken,
        {
          actorUid: claims.uid,
          actorEmail: claims.email,
          targetUid: target.uid,
          targetEmail: target.email,
          action: resolveAuditAction(target, nextRole, nextStatus),
          before: { role: target.role, status: target.status },
          after: { role: nextRole, status: nextStatus },
          ...(rejectionReason ? { note: rejectionReason } : {}),
        },
        fetchImpl,
      );
    }

    return jsonResponse({ ok: true, user: updatedUser });
  } catch (err) {
    console.error('[admin/users/[uid]]', err);
    return jsonResponse({ ok: false, error: 'Failed to update user' }, 500);
  }
}

export const PATCH = (request: Request) => handleAdminUserByUidRequest(request);
export const DELETE = (request: Request) => handleAdminUserByUidRequest(request);
export default createDualHandler((request) => handleAdminUserByUidRequest(request));
