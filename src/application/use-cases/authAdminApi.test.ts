import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { handleRegisterRequest } from '../../../api/auth/register';
import { handleRecordLoginRequest } from '../../../api/auth/record-login';
import adminUsersDualHandler, { handleAdminUsersRequest } from '../../../api/admin/users';
import { handleAdminUserByUidRequest } from '../../../api/admin/users/[uid]';
import { handleRoomNotifyRequest } from '../../../api/room-notify';
import { toFirestoreFields } from '../../../api/_lib/firebaseAdmin';
import { createDualHandler, type VercelNodeRes } from '../../../api/_lib/http';

const PROJECT_ID = 'evermore-test-proj';

function b64url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function arrayBufferToPem(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin);
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----`;
}

let privateKey!: CryptoKey;
let publicJwk!: JsonWebKey & { kid?: string };
let serviceAccountJson = '';

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  privateKey = pair.privateKey;
  const exportedPkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
  const exportedJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  publicJwk = { ...exportedJwk, kid: 'test-kid-1' };

  serviceAccountJson = JSON.stringify({
    project_id: PROJECT_ID,
    client_email: 'firebase-adminsdk@evermore-test-proj.iam.gserviceaccount.com',
    private_key: arrayBufferToPem(exportedPkcs8),
  });
});

async function signIdToken(claims: {
  sub: string;
  email: string;
  provider?: string;
  role?: 'admin' | 'user';
  status?: 'pending' | 'active' | 'rejected' | 'disabled';
  auth_time?: number;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(
    new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-kid-1' })),
  );
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: `https://securetoken.google.com/${PROJECT_ID}`,
        aud: PROJECT_ID,
        sub: claims.sub,
        email: claims.email,
        iat: now,
        auth_time: claims.auth_time ?? now,
        exp: now + 3600,
        role: claims.role,
        status: claims.status,
        firebase: { sign_in_provider: claims.provider ?? 'password' },
      }),
    ),
  );
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
}

interface FakeStore {
  authUsers: Map<
    string,
    { uid: string; email: string; displayName: string; disabled: boolean; validSince?: string; claims?: string }
  >;
  profiles: Map<string, Record<string, unknown>>;
  auditLogs: Array<{ id: string; data: Record<string, unknown> }>;
  duplicateEmail?: string;
}

function createFakeFetch(store: FakeStore): typeof fetch {
  let seq = 1;
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);

    if (url.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock-access-token', expires_in: 3600 }), {
        status: 200,
      });
    }

    if (url.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 });
    }

    // Identity Toolkit endpoints
    if (url.endsWith('/accounts')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        email: string;
        displayName: string;
        disabled?: boolean;
      };
      if (
        store.duplicateEmail === body.email ||
        Array.from(store.authUsers.values()).some((u) => u.email === body.email)
      ) {
        return new Response(JSON.stringify({ error: { message: 'EMAIL_EXISTS' } }), { status: 400 });
      }
      const uid = `uid-${seq++}`;
      store.authUsers.set(uid, {
        uid,
        email: body.email,
        displayName: body.displayName,
        disabled: Boolean(body.disabled),
      });
      return new Response(JSON.stringify({ localId: uid, email: body.email }), { status: 200 });
    }

    if (url.endsWith('/accounts:update')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        localId: string;
        disableUser?: boolean;
        customAttributes?: string;
        validSince?: string;
        displayName?: string;
      };
      const u = store.authUsers.get(body.localId);
      if (u) {
        if (body.disableUser !== undefined) u.disabled = body.disableUser;
        if (body.customAttributes !== undefined) u.claims = body.customAttributes;
        if (body.validSince !== undefined) u.validSince = body.validSince;
        if (body.displayName !== undefined) u.displayName = body.displayName;
      }
      return new Response(JSON.stringify({ localId: body.localId }), { status: 200 });
    }

    if (url.endsWith('/accounts:lookup')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { localId: string[] };
      const uid = body.localId?.[0];
      const u = uid ? store.authUsers.get(uid) : undefined;
      return new Response(
        JSON.stringify({
          users: u
            ? [
                {
                  localId: u.uid,
                  email: u.email,
                  disabled: u.disabled,
                  validSince: u.validSince ?? '0',
                },
              ]
            : [],
        }),
        { status: 200 },
      );
    }

    if (url.endsWith('/accounts:delete')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { localId: string };
      store.authUsers.delete(body.localId);
      return new Response(JSON.stringify({}), { status: 200 });
    }

    if (url.endsWith('/accounts:sendOobCode')) {
      return new Response(JSON.stringify({ email: 'sent@example.com' }), { status: 200 });
    }

    // Firestore REST endpoints
    const docMarker = `/projects/${PROJECT_ID}/databases/(default)/documents/`;
    const idx = url.indexOf(docMarker);
    if (idx !== -1) {
      const rel = url.slice(idx + docMarker.length).split('?')[0];
      const method = (init?.method ?? 'GET').toUpperCase();

      if (rel === 'userProfiles' && method === 'GET') {
        const documents = Array.from(store.profiles.entries()).map(([id, data]) => ({
          name: `projects/${PROJECT_ID}/databases/(default)/documents/userProfiles/${id}`,
          fields: toFirestoreFields(data),
        }));
        return new Response(JSON.stringify({ documents }), { status: 200 });
      }

      if (rel.startsWith('userProfiles/')) {
        const uid = rel.slice('userProfiles/'.length);
        if (method === 'GET') {
          const data = store.profiles.get(uid);
          if (!data) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
          return new Response(
            JSON.stringify({
              name: `projects/${PROJECT_ID}/databases/(default)/documents/userProfiles/${uid}`,
              fields: toFirestoreFields(data),
            }),
            { status: 200 },
          );
        }
        if (method === 'PATCH') {
          const body = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, unknown> };
          // Unwrap simply by reading raw values passed via toFirestoreFields in tests
          const unwrapped: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(body.fields ?? {})) {
            const val = v as Record<string, unknown>;
            if ('stringValue' in val) unwrapped[k] = val.stringValue;
            else if ('booleanValue' in val) unwrapped[k] = val.booleanValue;
            else if ('integerValue' in val) unwrapped[k] = Number(val.integerValue);
            else if ('nullValue' in val) unwrapped[k] = null;
          }
          store.profiles.set(uid, unwrapped);
          return new Response(JSON.stringify({ name: rel }), { status: 200 });
        }
        if (method === 'DELETE') {
          store.profiles.delete(uid);
          return new Response(JSON.stringify({}), { status: 200 });
        }
      }

      if (rel === 'adminAuditLogs' && method === 'POST') {
        const id = `log-${seq++}`;
        const body = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, unknown> };
        store.auditLogs.push({ id, data: body.fields });
        return new Response(
          JSON.stringify({
            name: `projects/${PROJECT_ID}/databases/(default)/documents/adminAuditLogs/${id}`,
          }),
          { status: 200 },
        );
      }
    }

    return new Response(JSON.stringify({ error: `Unhandled mock URL: ${url}` }), { status: 500 });
  }) as typeof fetch;
}

describe('Auth & Admin API handlers', () => {
  const prevServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const prevBootstrap = process.env.BOOTSTRAP_ADMIN_EMAILS;

  beforeEach(() => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = serviceAccountJson;
    process.env.BOOTSTRAP_ADMIN_EMAILS = 'founder@evermore.app';
  });

  afterEach(() => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevServiceAccount;
    process.env.BOOTSTRAP_ADMIN_EMAILS = prevBootstrap;
  });

  it('registers standard users as pending and bootstrap emails as active admin', async () => {
    const store: FakeStore = {
      authUsers: new Map(),
      profiles: new Map(),
      auditLogs: [],
    };
    const fakeFetch = createFakeFetch(store);

    const standardRes = await handleRegisterRequest(
      new Request('https://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Amara Putri',
          email: 'amara@example.com',
          password: 'password-123',
        }),
      }),
      fakeFetch,
    );
    expect(standardRes.status).toBe(201);
    const standardJson = (await standardRes.json()) as { role: string; status: string };
    expect(standardJson.role).toBe('user');
    expect(standardJson.status).toBe('pending');

    const adminRes = await handleRegisterRequest(
      new Request('https://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Founder Admin',
          email: 'founder@evermore.app',
          password: 'password-123',
        }),
      }),
      fakeFetch,
    );
    expect(adminRes.status).toBe(201);
    const adminJson = (await adminRes.json()) as { role: string; status: string };
    expect(adminJson.role).toBe('admin');
    expect(adminJson.status).toBe('active');

    const dupRes = await handleRegisterRequest(
      new Request('https://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Dup',
          email: 'amara@example.com',
          password: 'password-123',
        }),
      }),
      fakeFetch,
    );
    expect(dupRes.status).toBe(409);
  });

  it('rejects anonymous or unapproved tokens on /api/room-notify with 403', async () => {
    const anonToken = await signIdToken({
      sub: 'anon-1',
      email: '',
      provider: 'anonymous',
    });
    const pendingToken = await signIdToken({
      sub: 'user-1',
      email: 'pending@example.com',
      provider: 'password',
      role: 'user',
      status: 'pending',
    });

    const fakeFetch = createFakeFetch({
      authUsers: new Map(),
      profiles: new Map(),
      auditLogs: [],
    });

    const anonRes = await handleRoomNotifyRequest(
      new Request('https://localhost/api/room-notify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${anonToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: 'room1234' }),
      }),
      fakeFetch,
    );
    expect(anonRes.status).toBe(403);

    const pendingRes = await handleRoomNotifyRequest(
      new Request('https://localhost/api/room-notify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pendingToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: 'room1234' }),
      }),
      fakeFetch,
    );
    expect(pendingRes.status).toBe(403);
  });

  it('enforces admin RBAC, approves pending users, revokes suspended users, and writes audit logs', async () => {
    const store: FakeStore = {
      authUsers: new Map([
        ['admin-1', { uid: 'admin-1', email: 'admin@evermore.app', displayName: 'Admin', disabled: false }],
        ['user-1', { uid: 'user-1', email: 'partner@evermore.app', displayName: 'Partner', disabled: false }],
      ]),
      profiles: new Map([
        [
          'admin-1',
          {
            uid: 'admin-1',
            email: 'admin@evermore.app',
            displayName: 'Admin',
            role: 'admin',
            status: 'active',
            createdAt: '2026-10-01T00:00:00Z',
            updatedAt: '2026-10-01T00:00:00Z',
          },
        ],
        [
          'user-1',
          {
            uid: 'user-1',
            email: 'partner@evermore.app',
            displayName: 'Partner',
            role: 'user',
            status: 'pending',
            createdAt: '2026-10-02T00:00:00Z',
            updatedAt: '2026-10-02T00:00:00Z',
          },
        ],
      ]),
      auditLogs: [],
    };
    const fakeFetch = createFakeFetch(store);

    const userToken = await signIdToken({
      sub: 'user-1',
      email: 'partner@evermore.app',
      role: 'user',
      status: 'active',
    });
    const adminToken = await signIdToken({
      sub: 'admin-1',
      email: 'admin@evermore.app',
      role: 'admin',
      status: 'active',
    });

    // Non-admin blocked
    const forbiddenRes = await handleAdminUsersRequest(
      new Request('https://localhost/api/admin/users', {
        headers: { Authorization: `Bearer ${userToken}` },
      }),
      fakeFetch,
    );
    expect(forbiddenRes.status).toBe(403);

    // Admin lists users
    const listRes = await handleAdminUsersRequest(
      new Request('https://localhost/api/admin/users', {
        headers: { Authorization: `Bearer ${adminToken}` },
      }),
      fakeFetch,
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { users: unknown[]; summary: { pending: number } };
    expect(listBody.users).toHaveLength(2);
    expect(listBody.summary.pending).toBe(1);

    // Admin cannot demote self
    const selfDemoteRes = await handleAdminUserByUidRequest(
      new Request('https://localhost/api/admin/users/admin-1', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'user' }),
      }),
      fakeFetch,
    );
    expect(selfDemoteRes.status).toBe(400);

    // Admin approves pending user
    const approveRes = await handleAdminUserByUidRequest(
      new Request('https://localhost/api/admin/users/user-1', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'active' }),
      }),
      fakeFetch,
    );
    expect(approveRes.status).toBe(200);
    expect(store.profiles.get('user-1')?.status).toBe('active');
    expect(store.auditLogs).toHaveLength(1);

    // Admin suspends user -> sets Firebase Auth disabled & validSince
    const suspendRes = await handleAdminUserByUidRequest(
      new Request('https://localhost/api/admin/users/user-1', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'disabled' }),
      }),
      fakeFetch,
    );
    expect(suspendRes.status).toBe(200);
    expect(store.authUsers.get('user-1')?.disabled).toBe(true);
    expect(store.authUsers.get('user-1')?.validSince).toBeTruthy();
    expect(store.auditLogs).toHaveLength(2);
  });

  it('bootstraps legacy password users missing claims on /api/auth/record-login', async () => {
    const store: FakeStore = {
      authUsers: new Map([
        ['legacy-admin', { uid: 'legacy-admin', email: 'founder@evermore.app', displayName: 'Founder', disabled: false }],
        ['legacy-user', { uid: 'legacy-user', email: 'regular@evermore.app', displayName: 'Regular', disabled: false }],
      ]),
      profiles: new Map(),
      auditLogs: [],
    };
    const fakeFetch = createFakeFetch(store);

    const legacyAdminToken = await signIdToken({
      sub: 'legacy-admin',
      email: 'founder@evermore.app',
      provider: 'password',
    });
    const adminRes = await handleRecordLoginRequest(
      new Request('https://localhost/api/auth/record-login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${legacyAdminToken}` },
      }),
      fakeFetch,
    );
    expect(adminRes.status).toBe(200);
    const adminBody = (await adminRes.json()) as { role: string; status: string; claimsUpdated: boolean };
    expect(adminBody).toEqual({ ok: true, role: 'admin', status: 'active', claimsUpdated: true });
    expect(JSON.parse(store.authUsers.get('legacy-admin')?.claims ?? '{}')).toEqual({
      role: 'admin',
      status: 'active',
    });
    expect(store.profiles.get('legacy-admin')?.role).toBe('admin');

    const legacyUserToken = await signIdToken({
      sub: 'legacy-user',
      email: 'regular@evermore.app',
      provider: 'password',
    });
    const userRes = await handleRecordLoginRequest(
      new Request('https://localhost/api/auth/record-login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${legacyUserToken}` },
      }),
      fakeFetch,
    );
    expect(userRes.status).toBe(200);
    const userBody = (await userRes.json()) as { role: string; status: string; claimsUpdated: boolean };
    expect(userBody).toEqual({ ok: true, role: 'user', status: 'pending', claimsUpdated: true });

    const pendingToken = await signIdToken({
      sub: 'legacy-user',
      email: 'regular@evermore.app',
      provider: 'password',
      role: 'user',
      status: 'pending',
    });
    const blockedRes = await handleRecordLoginRequest(
      new Request('https://localhost/api/auth/record-login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pendingToken}` },
      }),
      fakeFetch,
    );
    expect(blockedRes.status).toBe(403);
  });

  it('rejects deleted or disabled accounts with active claims on /api/auth/record-login', async () => {
    const store: FakeStore = {
      authUsers: new Map([
        [
          'disabled-user',
          {
            uid: 'disabled-user',
            email: 'disabled@example.com',
            displayName: 'Disabled',
            disabled: true,
            claims: JSON.stringify({ role: 'user', status: 'active' }),
          },
        ],
        [
          'deleted-profile-user',
          {
            uid: 'deleted-profile-user',
            email: 'deleted@example.com',
            displayName: 'Deleted',
            disabled: false,
            claims: JSON.stringify({ role: 'user', status: 'active' }),
          },
        ],
      ]),
      profiles: new Map(),
      auditLogs: [],
    };
    const fakeFetch = createFakeFetch(store);

    const disabledToken = await signIdToken({
      sub: 'disabled-user',
      email: 'disabled@example.com',
      provider: 'password',
      role: 'user',
      status: 'active',
    });
    const disabledRes = await handleRecordLoginRequest(
      new Request('https://localhost/api/auth/record-login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${disabledToken}` },
      }),
      fakeFetch,
    );
    expect(disabledRes.status).toBe(403);
    expect(store.profiles.has('disabled-user')).toBe(false);

    const deletedProfileToken = await signIdToken({
      sub: 'deleted-profile-user',
      email: 'deleted@example.com',
      provider: 'password',
      role: 'user',
      status: 'active',
    });
    const deletedRes = await handleRecordLoginRequest(
      new Request('https://localhost/api/auth/record-login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${deletedProfileToken}` },
      }),
      fakeFetch,
    );
    expect(deletedRes.status).toBe(403);
    expect(store.profiles.has('deleted-profile-user')).toBe(false);
  });

  it('handles Vercel Node-style (req, res) invocations on /api/admin/users via createDualHandler', async () => {
    const createMockNodeRes = () => {
      let statusCode = 0;
      const headers: Record<string, string> = {};
      let bodyText = '';
      const res: VercelNodeRes = {
        status(code) {
          statusCode = code;
          return res;
        },
        setHeader(name, value) {
          headers[name.toLowerCase()] = value;
        },
        send(body) {
          bodyText = body;
        },
      };
      return {
        res,
        read: () => ({ statusCode, headers, body: JSON.parse(bodyText) as Record<string, unknown> }),
      };
    };

    const unauthMock = createMockNodeRes();
    await adminUsersDualHandler(
      { method: 'GET', url: '/api/admin/users', headers: {} },
      unauthMock.res,
    );
    const unauthOut = unauthMock.read();
    expect(unauthOut.statusCode).toBe(401);
    expect(unauthOut.headers['content-type']).toContain('application/json');
    expect(unauthOut.body).toEqual({ ok: false, error: 'Missing Authorization Bearer token' });

    const store: FakeStore = {
      authUsers: new Map([
        ['admin-1', { uid: 'admin-1', email: 'admin@evermore.app', displayName: 'Admin', disabled: false }],
        ['user-1', { uid: 'user-1', email: 'partner@evermore.app', displayName: 'Partner', disabled: false }],
      ]),
      profiles: new Map([
        [
          'admin-1',
          {
            uid: 'admin-1',
            email: 'admin@evermore.app',
            displayName: 'Admin',
            role: 'admin',
            status: 'active',
            createdAt: '2026-10-01T00:00:00Z',
            updatedAt: '2026-10-01T00:00:00Z',
          },
        ],
        [
          'user-1',
          {
            uid: 'user-1',
            email: 'partner@evermore.app',
            displayName: 'Partner',
            role: 'user',
            status: 'pending',
            createdAt: '2026-10-02T00:00:00Z',
            updatedAt: '2026-10-02T00:00:00Z',
          },
        ],
      ]),
      auditLogs: [],
    };
    const fakeFetch = createFakeFetch(store);
    const adminToken = await signIdToken({
      sub: 'admin-1',
      email: 'admin@evermore.app',
      role: 'admin',
      status: 'active',
    });

    const nodeHandler = createDualHandler((req) => handleAdminUsersRequest(req, fakeFetch));
    const listMock = createMockNodeRes();
    await nodeHandler(
      {
        method: 'GET',
        url: '/api/admin/users',
        headers: { authorization: `Bearer ${adminToken}` },
      },
      listMock.res,
    );
    const listOut = listMock.read();
    expect(listOut.statusCode).toBe(200);
    expect(listOut.body.ok).toBe(true);
    expect(listOut.body.users).toHaveLength(2);
    expect(listOut.body.summary).toEqual({
      total: 2,
      pending: 1,
      active: 1,
      disabled: 0,
      rejected: 0,
      admins: 1,
    });
  });
});
