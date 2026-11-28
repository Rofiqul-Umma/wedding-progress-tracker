import { getFirestoreDoc, sendAdminPasswordReset } from '../../../_lib/firebaseAdmin.js';
import { createDualHandler } from '../../../_lib/pushFormat.js';
import { jsonResponse, mapUserProfileDoc, requireAdminAuth, writeAuditLog } from '../../_auth.js';

function extractUid(requestUrl: string): string | null {
  try {
    const pathname = new URL(requestUrl).pathname;
    const match = pathname.match(/\/api\/admin\/users\/([^/]+)\/reset-password$/);
    const uid = match ? decodeURIComponent(match[1]) : '';
    return /^[A-Za-z0-9_-]{4,128}$/.test(uid) ? uid : null;
  } catch {
    return null;
  }
}

export async function handleAdminResetPasswordRequest(
  request: Request,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
  }

  const targetUid = extractUid(request.url);
  if (!targetUid) {
    return jsonResponse({ ok: false, error: 'Invalid user id' }, 400);
  }

  const auth = await requireAdminAuth(request, fetchImpl);
  if (!auth.ok) return auth.response;

  const { creds, accessToken, claims } = auth.ctx;

  try {
    const raw = await getFirestoreDoc(creds, accessToken, `userProfiles/${targetUid}`, fetchImpl);
    if (!raw) {
      return jsonResponse({ ok: false, error: 'User not found' }, 404);
    }
    const target = mapUserProfileDoc(targetUid, raw);
    if (!target.email) {
      return jsonResponse({ ok: false, error: 'User has no email address' }, 400);
    }

    await sendAdminPasswordReset(creds, accessToken, target.email, fetchImpl);

    await writeAuditLog(
      creds,
      accessToken,
      {
        actorUid: claims.uid,
        actorEmail: claims.email,
        targetUid: target.uid,
        targetEmail: target.email,
        action: 'password_reset_sent',
      },
      fetchImpl,
    );

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error('[admin/users/reset-password]', err);
    return jsonResponse({ ok: false, error: 'Failed to send password reset email' }, 500);
  }
}

export const POST = (request: Request) => handleAdminResetPasswordRequest(request);
export default createDualHandler((request) => handleAdminResetPasswordRequest(request));
