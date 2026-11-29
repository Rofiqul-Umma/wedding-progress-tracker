import {
  createAuthUser,
  deleteAuthUser,
  deleteFirestoreDoc,
  IdentityToolkitError,
  listFirestoreDocs,
  sendAdminPasswordReset,
  setFirestoreDoc,
  updateAuthUser,
} from '../_lib/firebaseAdmin.js';
import { createDualHandler } from '../_lib/pushFormat.js';
import { jsonResponse, mapUserProfileDoc, requireAdminAuth, writeAuditLog } from './_auth.js';
import {
  normalizeEmail,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../../src/application/use-cases/authValidation.js';
import { filterUsers, summarizeUsers } from '../../src/application/use-cases/userManagement.js';
import type { ManagedUser, UserRole, UserStatus } from '../../src/domain/entities/user';

interface CreateUserBody {
  displayName?: unknown;
  email?: unknown;
  password?: unknown;
  sendResetEmail?: unknown;
  role?: unknown;
}

function generateRandomPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleAdminUsersRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const auth = await requireAdminAuth(request, fetchImpl);
  if (!auth.ok) return auth.response;

  const { creds, accessToken, claims } = auth.ctx;

  if (request.method === 'GET') {
    try {
      const url = new URL(request.url);
      const statusParam = url.searchParams.get('status') as UserStatus | 'all' | null;
      const roleParam = url.searchParams.get('role') as UserRole | 'all' | null;
      const q = url.searchParams.get('q') ?? '';

      const docs = await listFirestoreDocs(creds, accessToken, 'userProfiles', fetchImpl);
      const allUsers: ManagedUser[] = docs
        .map((d) => mapUserProfileDoc(d.id, d.data))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const summary = summarizeUsers(allUsers);
      const users = filterUsers(allUsers, {
        status: statusParam ?? 'all',
        role: roleParam ?? 'all',
        q,
      });

      return jsonResponse({ ok: true, users, summary });
    } catch (err) {
      console.error('[admin/users GET]', err);
      return jsonResponse({ ok: false, error: 'Failed to list users' }, 500);
    }
  }

  // POST: create active user directly
  let body: CreateUserBody;
  try {
    body = (await request.json()) as CreateUserBody;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const sendResetEmail = body.sendResetEmail === true;
  const role: UserRole = body.role === 'admin' ? 'admin' : 'user';
  const rawPassword = typeof body.password === 'string' ? body.password : '';

  const nameErr = validateDisplayName(displayName);
  const emailErr = validateEmail(email);
  const passwordErr = sendResetEmail && !rawPassword ? null : validatePassword(rawPassword);

  if (nameErr || emailErr || passwordErr) {
    return jsonResponse(
      {
        ok: false,
        error: 'validation_failed',
        details: { displayName: nameErr, email: emailErr, password: passwordErr },
      },
      400,
    );
  }

  const effectivePassword = rawPassword || generateRandomPassword();
  let createdUid: string | null = null;
  let profileCreated = false;

  try {
    const created = await createAuthUser(
      creds,
      accessToken,
      { email, password: effectivePassword, displayName, disabled: false },
      fetchImpl,
    );
    createdUid = created.uid;

    await updateAuthUser(
      creds,
      accessToken,
      { uid: created.uid, customClaims: { role, status: 'active' } },
      fetchImpl,
    );

    const now = new Date().toISOString();
    const userDoc: ManagedUser = {
      uid: created.uid,
      email: created.email,
      displayName,
      role,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      approvedAt: now,
      approvedBy: claims.uid,
    };

    await setFirestoreDoc(
      creds,
      accessToken,
      `userProfiles/${created.uid}`,
      userDoc as unknown as Record<string, unknown>,
      fetchImpl,
    );
    profileCreated = true;

    let resetEmailSent = false;
    if (sendResetEmail) {
      await sendAdminPasswordReset(creds, accessToken, created.email, fetchImpl);
      resetEmailSent = true;
    }

    await writeAuditLog(
      creds,
      accessToken,
      {
        actorUid: claims.uid,
        actorEmail: claims.email,
        targetUid: created.uid,
        targetEmail: created.email,
        action: 'user_created',
        after: { role, status: 'active' },
      },
      fetchImpl,
    );

    return jsonResponse({ ok: true, user: userDoc, resetEmailSent }, 201);
  } catch (err) {
    if (profileCreated && createdUid) {
      await deleteFirestoreDoc(creds, accessToken, `userProfiles/${createdUid}`, fetchImpl).catch(
        () => {},
      );
    }
    if (createdUid) {
      await deleteAuthUser(creds, accessToken, createdUid, fetchImpl).catch(() => {});
    }
    if (err instanceof IdentityToolkitError && err.code === 'EMAIL_EXISTS') {
      return jsonResponse({ ok: false, error: 'email_exists' }, 409);
    }
    console.error('[admin/users POST]', err);
    return jsonResponse({ ok: false, error: 'Failed to create user' }, 500);
  }
}

export const GET = (request: Request) => handleAdminUsersRequest(request);
export const POST = (request: Request) => handleAdminUsersRequest(request);
export default createDualHandler((request) => handleAdminUsersRequest(request));
