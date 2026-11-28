import {
  getAccessToken,
  getFirestoreDoc,
  getServerEnv,
  lookupAuthUser,
  parseBootstrapAdminEmails,
  parseServiceAccount,
  setFirestoreDoc,
  updateAuthUser,
  verifyFirebaseIdTokenClaims,
} from '../_lib/firebaseAdmin.js';
import { createDualHandler } from '../_lib/pushFormat.js';
import { jsonResponse } from '../admin/_auth.js';
import type { UserRole, UserStatus } from '../../src/domain/entities/user';

function bearerFromRequest(request: Request): string {
  const authHeader = request.headers.get('authorization') ?? '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
}

export async function handleRecordLoginRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const env = getServerEnv();
  const creds = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!creds) {
    return jsonResponse(
      { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured' },
      503,
    );
  }

  const token = bearerFromRequest(request);
  if (!token) {
    return jsonResponse({ ok: false, error: 'Missing Authorization Bearer token' }, 401);
  }

  const claims = await verifyFirebaseIdTokenClaims(token, creds.project_id, fetchImpl);
  if (!claims) {
    return jsonResponse({ ok: false, error: 'Invalid Firebase ID token' }, 401);
  }

  if (claims.signInProvider !== 'password') {
    return jsonResponse({ ok: false, error: 'Password authentication required' }, 403);
  }

  if (claims.status !== null && claims.status !== 'active') {
    return jsonResponse({ ok: false, error: 'Approved account required' }, 403);
  }

  try {
    const accessToken = await getAccessToken(creds, fetchImpl);
    const existing = await getFirestoreDoc(
      creds,
      accessToken,
      `userProfiles/${claims.uid}`,
      fetchImpl,
    );
    const now = new Date().toISOString();

    // Legacy Firebase Auth user (e.g., previously created via Google Sign-In)
    // signing in with Email/Password for the first time without custom claims.
    if (claims.status === null) {
      const authRecord = await lookupAuthUser(creds, accessToken, claims.uid, fetchImpl);
      if (authRecord?.disabled) {
        return jsonResponse({ ok: false, error: 'Account is disabled' }, 403);
      }

      const bootstrapAdmins = parseBootstrapAdminEmails(env.BOOTSTRAP_ADMIN_EMAILS);
      const isBootstrapAdmin = bootstrapAdmins.has(claims.email);

      const role: UserRole =
        existing?.role === 'admin' || existing?.role === 'user'
          ? existing.role
          : isBootstrapAdmin
            ? 'admin'
            : 'user';

      const status: UserStatus =
        existing?.status === 'pending' ||
        existing?.status === 'active' ||
        existing?.status === 'rejected' ||
        existing?.status === 'disabled'
          ? existing.status
          : isBootstrapAdmin
            ? 'active'
            : 'pending';

      await updateAuthUser(
        creds,
        accessToken,
        { uid: claims.uid, customClaims: { role, status } },
        fetchImpl,
      );

      await setFirestoreDoc(
        creds,
        accessToken,
        `userProfiles/${claims.uid}`,
        {
          uid: claims.uid,
          email:
            typeof existing?.email === 'string' && existing.email
              ? existing.email
              : claims.email,
          displayName:
            typeof existing?.displayName === 'string' ? existing.displayName : '',
          role,
          status,
          ...(typeof existing?.rejectionReason === 'string' && existing.rejectionReason
            ? { rejectionReason: existing.rejectionReason }
            : {}),
          createdAt:
            typeof existing?.createdAt === 'string' && existing.createdAt
              ? existing.createdAt
              : now,
          updatedAt: now,
          ...(typeof existing?.approvedAt === 'string' && existing.approvedAt
            ? { approvedAt: existing.approvedAt }
            : isBootstrapAdmin
              ? { approvedAt: now, approvedBy: 'bootstrap' }
              : {}),
          ...(typeof existing?.approvedBy === 'string' && existing.approvedBy
            ? { approvedBy: existing.approvedBy }
            : {}),
          ...(status === 'active' ? { lastLoginAt: now } : {}),
        },
        fetchImpl,
      );

      return jsonResponse({ ok: true, role, status, claimsUpdated: true });
    }

    const role: UserRole = claims.role ?? 'user';
    const status: UserStatus = claims.status;

    await setFirestoreDoc(
      creds,
      accessToken,
      `userProfiles/${claims.uid}`,
      {
        uid: claims.uid,
        email:
          typeof existing?.email === 'string' && existing.email
            ? existing.email
            : claims.email,
        displayName:
          typeof existing?.displayName === 'string' ? existing.displayName : '',
        role: existing?.role === 'admin' || existing?.role === 'user' ? existing.role : role,
        status:
          existing?.status === 'pending' ||
          existing?.status === 'active' ||
          existing?.status === 'rejected' ||
          existing?.status === 'disabled'
            ? existing.status
            : status,
        ...(typeof existing?.rejectionReason === 'string' && existing.rejectionReason
          ? { rejectionReason: existing.rejectionReason }
          : {}),
        createdAt:
          typeof existing?.createdAt === 'string' && existing.createdAt
            ? existing.createdAt
            : now,
        updatedAt: now,
        ...(typeof existing?.approvedAt === 'string' && existing.approvedAt
          ? { approvedAt: existing.approvedAt }
          : {}),
        ...(typeof existing?.approvedBy === 'string' && existing.approvedBy
          ? { approvedBy: existing.approvedBy }
          : {}),
        lastLoginAt: now,
      },
      fetchImpl,
    );

    return jsonResponse({ ok: true, role, status });
  } catch (err) {
    console.error('[auth/record-login]', err);
    return jsonResponse({ ok: false, error: 'Failed to record login' }, 500);
  }
}

export const POST = (request: Request) => handleRecordLoginRequest(request);
export default createDualHandler((request) => handleRecordLoginRequest(request));
