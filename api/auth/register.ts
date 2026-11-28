import {
  createAuthUser,
  deleteAuthUser,
  getAccessToken,
  getServerEnv,
  IdentityToolkitError,
  parseBootstrapAdminEmails,
  parseServiceAccount,
  setFirestoreDoc,
  updateAuthUser,
} from '../_lib/firebaseAdmin.js';
import { createDualHandler } from '../_lib/pushFormat.js';
import { jsonResponse } from '../admin/_auth.js';
import {
  normalizeEmail,
  validateRegistrationInput,
} from '../../src/application/use-cases/authValidation.js';
import type { UserRole, UserStatus } from '../../src/domain/entities/user';

interface RegisterBody {
  displayName?: unknown;
  email?: unknown;
  password?: unknown;
}

export async function handleRegisterRequest(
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

  let body: RegisterBody;
  try {
    body = (await request.json()) as RegisterBody;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const validation = validateRegistrationInput({ displayName, email, password });
  if (!validation.valid) {
    return jsonResponse(
      { ok: false, error: 'validation_failed', details: validation.errors },
      400,
    );
  }

  const bootstrapAdmins = parseBootstrapAdminEmails(env.BOOTSTRAP_ADMIN_EMAILS);
  const isBootstrapAdmin = bootstrapAdmins.has(email);
  const role: UserRole = isBootstrapAdmin ? 'admin' : 'user';
  const status: UserStatus = isBootstrapAdmin ? 'active' : 'pending';

  let accessToken: string;
  try {
    accessToken = await getAccessToken(creds, fetchImpl);
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : 'Service unavailable' },
      500,
    );
  }

  let createdUid: string | null = null;
  try {
    const created = await createAuthUser(
      creds,
      accessToken,
      { email, password, displayName, disabled: false },
      fetchImpl,
    );
    createdUid = created.uid;

    await updateAuthUser(
      creds,
      accessToken,
      { uid: created.uid, customClaims: { role, status } },
      fetchImpl,
    );

    const now = new Date().toISOString();
    await setFirestoreDoc(
      creds,
      accessToken,
      `userProfiles/${created.uid}`,
      {
        uid: created.uid,
        email: created.email,
        displayName,
        role,
        status,
        createdAt: now,
        updatedAt: now,
        ...(isBootstrapAdmin ? { approvedAt: now, approvedBy: 'bootstrap' } : {}),
      },
      fetchImpl,
    );

    return jsonResponse({ ok: true, uid: created.uid, role, status }, 201);
  } catch (err) {
    if (createdUid) {
      await deleteAuthUser(creds, accessToken, createdUid, fetchImpl).catch(() => {});
    }
    if (err instanceof IdentityToolkitError) {
      if (err.code === 'EMAIL_EXISTS') {
        return jsonResponse({ ok: false, error: 'email_exists' }, 409);
      }
      if (err.code === 'INVALID_EMAIL') {
        return jsonResponse({ ok: false, error: 'invalid_email' }, 400);
      }
      if (err.code.startsWith('WEAK_PASSWORD')) {
        return jsonResponse({ ok: false, error: 'weak_password' }, 400);
      }
    }
    console.error('[auth/register]', err);
    return jsonResponse({ ok: false, error: 'registration_failed' }, 500);
  }
}

export const POST = (request: Request) => handleRegisterRequest(request);
export default createDualHandler((request) => handleRegisterRequest(request));
