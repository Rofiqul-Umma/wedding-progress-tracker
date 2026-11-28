import { getFirestoreDoc, setFirestoreDoc } from '../_lib/firebaseAdmin.js';
import { createDualHandler } from '../_lib/pushFormat.js';
import { jsonResponse, requireActiveAuth } from '../admin/_auth.js';

export async function handleRecordLoginRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const auth = await requireActiveAuth(request, fetchImpl);
  if (!auth.ok) return auth.response;

  const { creds, accessToken, claims } = auth.ctx;
  try {
    const existing = await getFirestoreDoc(
      creds,
      accessToken,
      `userProfiles/${claims.uid}`,
      fetchImpl,
    );
    const now = new Date().toISOString();
    const role = claims.role ?? 'user';
    const status = claims.status ?? 'active';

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
