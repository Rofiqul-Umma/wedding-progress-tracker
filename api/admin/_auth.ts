import {
  createFirestoreDoc,
  getAccessToken,
  getFirestoreDoc,
  getServerEnv,
  lookupAuthUser,
  parseServiceAccount,
  verifyFirebaseIdTokenClaims,
  type ServiceAccountCredentials,
  type VerifiedIdTokenClaims,
} from '../_lib/firebaseAdmin.js';
import type {
  AdminAuditAction,
  ManagedUser,
  UserRole,
  UserStatus,
} from '../../src/domain/entities/user';

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export interface AuthContext {
  creds: ServiceAccountCredentials;
  accessToken: string;
  claims: VerifiedIdTokenClaims;
}

function bearerFromRequest(request: Request): string {
  const authHeader = request.headers.get('authorization') ?? '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
}

export function mapUserProfileDoc(uid: string, raw: Record<string, unknown>): ManagedUser {
  const role: UserRole = raw.role === 'admin' ? 'admin' : 'user';
  const status: UserStatus =
    raw.status === 'active' ||
    raw.status === 'rejected' ||
    raw.status === 'disabled' ||
    raw.status === 'pending'
      ? raw.status
      : 'pending';
  return {
    uid,
    email: typeof raw.email === 'string' ? raw.email : '',
    displayName: typeof raw.displayName === 'string' ? raw.displayName : '',
    role,
    status,
    ...(typeof raw.rejectionReason === 'string' && raw.rejectionReason
      ? { rejectionReason: raw.rejectionReason }
      : {}),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    ...(typeof raw.approvedAt === 'string' && raw.approvedAt ? { approvedAt: raw.approvedAt } : {}),
    ...(typeof raw.approvedBy === 'string' && raw.approvedBy ? { approvedBy: raw.approvedBy } : {}),
    ...(typeof raw.lastLoginAt === 'string' && raw.lastLoginAt
      ? { lastLoginAt: raw.lastLoginAt }
      : {}),
  };
}

/** Verify an active, non-anonymous password-authenticated caller. */
export async function requireActiveAuth(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; ctx: AuthContext } | { ok: false; response: Response }> {
  const env = getServerEnv();
  const creds = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!creds) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured' },
        503,
      ),
    };
  }

  const token = bearerFromRequest(request);
  if (!token) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'Missing Authorization Bearer token' }, 401),
    };
  }

  const claims = await verifyFirebaseIdTokenClaims(token, creds.project_id, fetchImpl);
  if (!claims) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'Invalid Firebase ID token' }, 401),
    };
  }

  if (claims.signInProvider !== 'password' || claims.status !== 'active') {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'Approved account required' }, 403),
    };
  }

  try {
    const accessToken = await getAccessToken(creds, fetchImpl);
    return { ok: true, ctx: { creds, accessToken, claims } };
  } catch (err) {
    console.error('[auth/requireActiveAuth]', err);
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'Authentication verification failed' }, 500),
    };
  }
}

/**
 * Verify that the caller holds a valid active `admin` token AND still has
 * `role === 'admin'` and `status === 'active'` in live `userProfiles/{uid}` and Firebase Auth.
 */
export async function requireAdminAuth(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; ctx: AuthContext } | { ok: false; response: Response }> {
  const active = await requireActiveAuth(request, fetchImpl);
  if (!active.ok) return active;

  const { creds, accessToken, claims } = active.ctx;
  if (claims.role !== 'admin') {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'Admin role required' }, 403),
    };
  }

  try {
    const [liveProfile, authRecord] = await Promise.all([
      getFirestoreDoc(creds, accessToken, `userProfiles/${claims.uid}`, fetchImpl),
      lookupAuthUser(creds, accessToken, claims.uid, fetchImpl),
    ]);

    if (
      !liveProfile ||
      liveProfile.role !== 'admin' ||
      liveProfile.status !== 'active' ||
      !authRecord ||
      authRecord.disabled ||
      (authRecord.validSinceSec > 0 && claims.authTime > 0 && claims.authTime < authRecord.validSinceSec)
    ) {
      return {
        ok: false,
        response: jsonResponse({ ok: false, error: 'Admin privileges are no longer active' }, 403),
      };
    }

    return active;
  } catch (err) {
    console.error('[auth/requireAdminAuth]', err);
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'Admin authorization check failed' }, 500),
    };
  }
}

export async function writeAuditLog(
  creds: ServiceAccountCredentials,
  accessToken: string,
  entry: {
    actorUid: string;
    actorEmail: string;
    targetUid: string;
    targetEmail: string;
    action: AdminAuditAction;
    before?: Partial<Pick<ManagedUser, 'role' | 'status'>>;
    after?: Partial<Pick<ManagedUser, 'role' | 'status'>>;
    note?: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  await createFirestoreDoc(
    creds,
    accessToken,
    'adminAuditLogs',
    {
      ...entry,
      createdAt: new Date().toISOString(),
    },
    fetchImpl,
  );
}
