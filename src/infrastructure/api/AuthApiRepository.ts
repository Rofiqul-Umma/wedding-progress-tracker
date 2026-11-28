import type { UserRole, UserStatus } from '@domain/entities/user';

export class AuthApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface RegisterResponse {
  uid: string;
  role: UserRole;
  status: UserStatus;
}

export interface RecordLoginResponse {
  ok: boolean;
  claimsUpdated?: boolean;
}

/** Register a new Email/Password user via the server-side registration endpoint. */
export async function registerUser(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<RegisterResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    uid?: string;
    role?: UserRole;
    status?: UserStatus;
    error?: string;
  };
  if (!res.ok || !body.ok || !body.uid) {
    throw new AuthApiError(body.error ?? 'registration_failed', body.error ?? 'Registration failed');
  }
  return {
    uid: body.uid,
    role: body.role ?? 'user',
    status: body.status ?? 'pending',
  };
}

/**
 * Sync login timestamp and, for legacy Firebase Auth users missing custom claims,
 * bootstrap their `role`/`status` claims & `userProfiles` document on first sign-in.
 */
export async function recordUserLogin(idToken: string): Promise<RecordLoginResponse> {
  try {
    const res = await fetch('/api/auth/record-login', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!res.ok) return { ok: false };
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      claimsUpdated?: boolean;
    };
    return {
      ok: Boolean(body.ok),
      claimsUpdated: Boolean(body.claimsUpdated),
    };
  } catch {
    return { ok: false };
  }
}
