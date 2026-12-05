import type { BudgetItem, Lang, Task } from '../../src/domain/entities/types';
import type { UserRole, UserStatus } from '../../src/domain/entities/user';

export interface ServiceAccountCredentials {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface StoredPushToken {
  /** Full Firestore document path: `users/{uid}/pushTokens/{id}` or `rooms/{roomId}/pushTokens/{uid}`. */
  docPath: string;
  /** Parent plan path: `users/{uid}` or `rooms/{roomId}`. */
  spacePath: string;
  /** Document ID (`tokenId` or `clientId`). */
  docId: string;
  token: string;
  lang: Lang;
  currency: string;
  tzOffsetMin: number;
}

export interface FcmOutgoingMessage {
  token: string;
  title: string;
  body: string;
  link: string;
  data?: Record<string, string>;
}

export interface VerifiedIdTokenClaims {
  uid: string;
  email: string;
  signInProvider: string;
  role: UserRole | null;
  status: UserStatus | null;
  authTime: number;
  iat: number;
  exp: number;
}

interface EnvSource {
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  CRON_SECRET?: string;
  BOOTSTRAP_ADMIN_EMAILS?: string;
}

export function getServerEnv(): EnvSource {
  const g = globalThis as unknown as { process?: { env?: EnvSource } };
  return g.process?.env ?? {};
}

export function parseBootstrapAdminEmails(raw?: string): Set<string> {
  const source = raw ?? getServerEnv().BOOTSTRAP_ADMIN_EMAILS ?? '';
  const out = new Set<string>();
  for (const part of source.split(',')) {
    const email = part.trim().toLowerCase();
    if (email) out.add(email);
  }
  return out;
}

export function parseServiceAccount(raw?: string): ServiceAccountCredentials | null {
  const input = (raw ?? getServerEnv().FIREBASE_SERVICE_ACCOUNT_JSON ?? '').trim();
  if (!input) return null;
  try {
    const jsonStr = input.startsWith('{') ? input : atob(input);
    const parsed = JSON.parse(jsonStr) as Partial<ServiceAccountCredentials>;
    if (
      typeof parsed.project_id === 'string' &&
      typeof parsed.client_email === 'string' &&
      typeof parsed.private_key === 'string'
    ) {
      return {
        project_id: parsed.project_id,
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlEncodeJson(obj: unknown): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify(obj)));
}

function base64UrlDecodeBytes(str: string): Uint8Array {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const base64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

let cachedAccessToken: { token: string; expiresAt: number; clientEmail: string } | null = null;

/** Mint an OAuth2 access token for Firestore, FCM HTTP v1, and Identity Toolkit Admin REST. */
export async function getAccessToken(
  creds: ServiceAccountCredentials,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    cachedAccessToken &&
    cachedAccessToken.clientEmail === creds.client_email &&
    cachedAccessToken.expiresAt - 60 > nowSec
  ) {
    return cachedAccessToken.token;
  }

  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: creds.client_email,
    sub: creds.client_email,
    aud: 'https://oauth2.googleapis.com/token',
    scope:
      'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/identitytoolkit',
    iat: nowSec,
    exp: nowSec + 3600,
  };

  const signingInput = `${base64UrlEncodeJson(header)}.${base64UrlEncodeJson(payload)}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(creds.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput),
  );

  const assertion = `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OAuth2 token exchange failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cachedAccessToken = {
    token: data.access_token,
    expiresAt: nowSec + (data.expires_in ?? 3600),
    clientEmail: creds.client_email,
  };
  return data.access_token;
}

interface JwkKey extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: JwkKey[]; expiresAt: number; fetchedAt: number } | null = null;

async function fetchJwks(
  fetchImpl: typeof fetch,
  nowSec: number,
  force = false,
): Promise<JwkKey[] | null> {
  if (!force && cachedJwks && cachedJwks.expiresAt > nowSec && cachedJwks.keys.length > 0) {
    return cachedJwks.keys;
  }
  if (force && cachedJwks && nowSec - cachedJwks.fetchedAt < 30) {
    return cachedJwks.keys;
  }
  const res = await fetchImpl(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  );
  if (!res.ok) return null;
  const body = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  if (keys.length > 0) {
    cachedJwks = { keys, expiresAt: nowSec + 3600, fetchedAt: nowSec };
  }
  return keys;
}

function asUserRole(val: unknown): UserRole | null {
  return val === 'admin' || val === 'user' ? val : null;
}

function asUserStatus(val: unknown): UserStatus | null {
  return val === 'pending' || val === 'active' || val === 'rejected' || val === 'disabled'
    ? val
    : null;
}

/** Verify a Firebase Auth ID token and return its verified identity & RBAC claims. */
export async function verifyFirebaseIdTokenClaims(
  idToken: string,
  projectId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VerifiedIdTokenClaims | null> {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecodeBytes(parts[0]))) as {
      alg?: string;
      kid?: string;
    };
    const claims = JSON.parse(new TextDecoder().decode(base64UrlDecodeBytes(parts[1]))) as {
      iss?: string;
      aud?: string;
      sub?: string;
      email?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      role?: unknown;
      status?: unknown;
      firebase?: { sign_in_provider?: string };
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      header.alg !== 'RS256' ||
      !header.kid ||
      claims.aud !== projectId ||
      claims.iss !== `https://securetoken.google.com/${projectId}` ||
      typeof claims.sub !== 'string' ||
      !claims.sub ||
      typeof claims.exp !== 'number' ||
      claims.exp <= nowSec
    ) {
      return null;
    }

    const initialKeys = await fetchJwks(fetchImpl, nowSec);
    if (!initialKeys) return null;

    let jwk = initialKeys.find((k) => k.kid === header.kid);
    if (!jwk) {
      const refreshedKeys = await fetchJwks(fetchImpl, nowSec, true);
      if (refreshedKeys) {
        jwk = refreshedKeys.find((k) => k.kid === header.kid);
      }
    }
    if (!jwk) return null;

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );

    const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const sigBytes = base64UrlDecodeBytes(parts[2]);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
      signedBytes,
    );
    if (!valid) return null;

    return {
      uid: claims.sub,
      email: typeof claims.email === 'string' ? claims.email.toLowerCase() : '',
      signInProvider: claims.firebase?.sign_in_provider ?? '',
      role: asUserRole(claims.role),
      status: asUserStatus(claims.status),
      authTime: typeof claims.auth_time === 'number' ? claims.auth_time : 0,
      iat: typeof claims.iat === 'number' ? claims.iat : 0,
      exp: claims.exp,
    };
  } catch {
    return null;
  }
}

/** Verify a Firebase Auth ID token and return its uid (`sub`), or `null` if invalid. */
export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  const claims = await verifyFirebaseIdTokenClaims(idToken, projectId, fetchImpl);
  return claims?.uid ?? null;
}

export interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  mapValue?: { fields?: Record<string, FirestoreValue> };
  arrayValue?: { values?: FirestoreValue[] };
}

export interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

export function unwrapFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue?.values ?? []).map(unwrapFirestoreValue);
  if ('mapValue' in val) return unwrapFirestoreFields(val.mapValue?.fields);
  return undefined;
}

export function unwrapFirestoreFields(
  fields: Record<string, FirestoreValue> | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = unwrapFirestoreValue(v);
  }
  return out;
}

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    return { mapValue: { fields: toFirestoreFields(val as Record<string, unknown>) } };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    fields[key] = toFirestoreValue(val);
  }
  return fields;
}

function docIdFromName(name: string): string {
  const idx = name.lastIndexOf('/');
  return idx === -1 ? name : name.slice(idx + 1);
}

/** Read a single Firestore document via REST, returning `null` if missing. */
export async function getFirestoreDoc(
  creds: ServiceAccountCredentials,
  accessToken: string,
  docPath: string,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, unknown> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents/${docPath}`;
  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore getDoc failed (${res.status}) for ${docPath}`);
  }
  const docObj = (await res.json()) as FirestoreDocument;
  return unwrapFirestoreFields(docObj.fields);
}

/** Write or overwrite a Firestore document via REST PATCH. */
export async function setFirestoreDoc(
  creds: ServiceAccountCredentials,
  accessToken: string,
  docPath: string,
  data: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents/${docPath}`;
  const res = await fetchImpl(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore setDoc failed (${res.status}) for ${docPath}: ${errText}`);
  }
}

/** Create a Firestore document with an auto-generated ID via REST POST. */
export async function createFirestoreDoc(
  creds: ServiceAccountCredentials,
  accessToken: string,
  collectionPath: string,
  data: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents/${collectionPath}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore createDoc failed (${res.status}) for ${collectionPath}: ${errText}`);
  }
  const created = (await res.json()) as FirestoreDocument;
  return docIdFromName(created.name);
}

/** List documents in a Firestore collection via REST, following pagination. */
export async function listFirestoreDocs(
  creds: ServiceAccountCredentials,
  accessToken: string,
  collectionPath: string,
  fetchImpl: typeof fetch = fetch,
  pageSize = 300,
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const out: Array<{ id: string; data: Record<string, unknown> }> = [];
  let pageToken = '';
  do {
    const qs = new URLSearchParams({ pageSize: String(pageSize) });
    if (pageToken) qs.set('pageToken', pageToken);
    const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents/${collectionPath}?${qs.toString()}`;
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 404) break;
    if (!res.ok) {
      throw new Error(`Firestore listDocs failed (${res.status}) for ${collectionPath}`);
    }
    const body = (await res.json()) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };
    for (const d of body.documents ?? []) {
      out.push({ id: docIdFromName(d.name), data: unwrapFirestoreFields(d.fields) });
    }
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

/** Delete a Firestore document via REST DELETE (ignores 404). */
export async function deleteFirestoreDoc(
  creds: ServiceAccountCredentials,
  accessToken: string,
  docPath: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents/${docPath}`;
  const res = await fetchImpl(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Firestore deleteDoc failed (${res.status}) for ${docPath}`);
  }
}

const USER_PLAN_SUBCOLLECTIONS = [
  'vendors',
  'budget',
  'tasks',
  'seserahan',
  'shopping',
  'contacts',
  'guests',
  'notes',
  'trash',
  'pushTokens',
] as const;

/** Purge all plan documents and root document under `users/{uid}`. */
export async function purgeUserPlanSpace(
  creds: ServiceAccountCredentials,
  accessToken: string,
  uid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  for (const sub of USER_PLAN_SUBCOLLECTIONS) {
    const docs = await listFirestoreDocs(creds, accessToken, `users/${uid}/${sub}`, fetchImpl);
    await Promise.all(
      docs.map((entry) =>
        deleteFirestoreDoc(creds, accessToken, `users/${uid}/${sub}/${entry.id}`, fetchImpl),
      ),
    );
  }
  await deleteFirestoreDoc(creds, accessToken, `users/${uid}`, fetchImpl);
}

// ---- Identity Toolkit Admin REST v1 helpers --------------------------------

export class IdentityToolkitError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function extractIdpErrorCode(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string } };
    return parsed.error?.message ?? 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}

export async function createAuthUser(
  creds: ServiceAccountCredentials,
  accessToken: string,
  input: { email: string; password: string; displayName: string; disabled?: boolean },
  fetchImpl: typeof fetch = fetch,
): Promise<{ uid: string; email: string }> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${creds.project_id}/accounts`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      displayName: input.displayName,
      disabled: Boolean(input.disabled),
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const code = extractIdpErrorCode(errText);
    throw new IdentityToolkitError(code, `createAuthUser failed (${res.status}): ${code}`);
  }
  const data = (await res.json()) as { localId: string; email?: string };
  return { uid: data.localId, email: (data.email ?? input.email).toLowerCase() };
}

export async function updateAuthUser(
  creds: ServiceAccountCredentials,
  accessToken: string,
  input: {
    uid: string;
    displayName?: string;
    disabled?: boolean;
    customClaims?: { role: UserRole; status: UserStatus };
    validSinceSec?: number;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${creds.project_id}/accounts:update`;
  const payload: Record<string, unknown> = { localId: input.uid };
  if (input.displayName !== undefined) payload.displayName = input.displayName;
  if (input.disabled !== undefined) payload.disableUser = input.disabled;
  if (input.customClaims !== undefined) {
    payload.customAttributes = JSON.stringify(input.customClaims);
  }
  if (input.validSinceSec !== undefined) {
    payload.validSince = String(input.validSinceSec);
  }

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const code = extractIdpErrorCode(errText);
    throw new IdentityToolkitError(code, `updateAuthUser failed (${res.status}): ${code}`);
  }
}

export async function lookupAuthUser(
  creds: ServiceAccountCredentials,
  accessToken: string,
  uid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ uid: string; email: string; disabled: boolean; validSinceSec: number } | null> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${creds.project_id}/accounts:lookup`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ localId: [uid] }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    users?: Array<{ localId: string; email?: string; disabled?: boolean; validSince?: string }>;
  };
  const user = data.users?.[0];
  if (!user) return null;
  return {
    uid: user.localId,
    email: (user.email ?? '').toLowerCase(),
    disabled: Boolean(user.disabled),
    validSinceSec: Number(user.validSince ?? '0') || 0,
  };
}

export async function deleteAuthUser(
  creds: ServiceAccountCredentials,
  accessToken: string,
  uid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${creds.project_id}/accounts:delete`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ localId: uid }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const code = extractIdpErrorCode(errText);
    if (code === 'USER_NOT_FOUND') return;
    throw new IdentityToolkitError(code, `deleteAuthUser failed (${res.status}): ${code}`);
  }
}

export async function sendAdminPasswordReset(
  creds: ServiceAccountCredentials,
  accessToken: string,
  email: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${creds.project_id}/accounts:sendOobCode`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requestType: 'PASSWORD_RESET',
      email,
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const code = extractIdpErrorCode(errText);
    throw new IdentityToolkitError(code, `sendAdminPasswordReset failed (${res.status}): ${code}`);
  }
}

// ---- Push Notifications & Plan State helpers -------------------------------

function parsePushTokenDoc(docObj: FirestoreDocument): StoredPushToken | null {
  // docObj.name ends with `/documents/users/{uid}/pushTokens/{id}` or `/documents/rooms/{roomId}/pushTokens/{id}`
  const marker = '/documents/';
  const idx = docObj.name.indexOf(marker);
  if (idx === -1) return null;
  const docPath = docObj.name.slice(idx + marker.length);
  const segments = docPath.split('/');
  if (segments.length !== 4 || segments[2] !== 'pushTokens') return null;

  const data = unwrapFirestoreFields(docObj.fields);
  if (typeof data.token !== 'string' || !data.token) return null;

  return {
    docPath,
    spacePath: `${segments[0]}/${segments[1]}`,
    docId: segments[3],
    token: data.token,
    lang: data.lang === 'id' ? 'id' : 'en',
    currency: typeof data.currency === 'string' && data.currency ? data.currency : 'USD',
    tzOffsetMin: typeof data.tzOffsetMin === 'number' ? data.tzOffsetMin : 0,
  };
}

/** Query all `pushTokens` documents across both `users/*` and `rooms/*`. */
export async function listAllPushTokens(
  creds: ServiceAccountCredentials,
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StoredPushToken[]> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents:runQuery`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'pushTokens', allDescendants: true }],
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Firestore runQuery pushTokens failed (${res.status})`);
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
  const out: StoredPushToken[] = [];
  for (const row of rows) {
    if (!row.document) continue;
    const parsed = parsePushTokenDoc(row.document);
    if (parsed) out.push(parsed);
  }
  return out;
}

/** List push tokens registered in a specific shared room (`rooms/{roomId}/pushTokens`). */
export async function listRoomPushTokens(
  creds: ServiceAccountCredentials,
  accessToken: string,
  roomId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<StoredPushToken[]> {
  const collectionPath = `rooms/${encodeURIComponent(roomId)}/pushTokens`;
  const docs = await listFirestoreDocs(creds, accessToken, collectionPath, fetchImpl);
  const out: StoredPushToken[] = [];
  for (const entry of docs) {
    if (typeof entry.data.token !== 'string' || !entry.data.token) continue;
    out.push({
      docPath: `${collectionPath}/${entry.id}`,
      spacePath: `rooms/${encodeURIComponent(roomId)}`,
      docId: entry.id,
      token: entry.data.token,
      lang: entry.data.lang === 'id' ? 'id' : 'en',
      currency:
        typeof entry.data.currency === 'string' && entry.data.currency ? entry.data.currency : 'USD',
      tzOffsetMin: typeof entry.data.tzOffsetMin === 'number' ? entry.data.tzOffsetMin : 0,
    });
  }
  return out;
}

/** Fetch `tasks` and `budget` for a plan space (`users/{uid}` or `rooms/{roomId}`). */
export async function fetchPlanNotificationState(
  creds: ServiceAccountCredentials,
  accessToken: string,
  spacePath: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ tasks: Task[]; budget: BudgetItem[] }> {
  const [rawTasksDocs, rawBudgetDocs] = await Promise.all([
    listFirestoreDocs(creds, accessToken, `${spacePath}/tasks`, fetchImpl),
    listFirestoreDocs(creds, accessToken, `${spacePath}/budget`, fetchImpl),
  ]);
  const rawTasks = rawTasksDocs.map((d) => d.data);
  const rawBudget = rawBudgetDocs.map((d) => d.data);

  const tasks: Task[] = rawTasks.map((t) => ({
    id: String(t.id ?? ''),
    title: String(t.title ?? ''),
    done: Boolean(t.done),
    due: typeof t.due === 'string' ? t.due : '',
    cat: typeof t.cat === 'string' ? t.cat : '',
    created: typeof t.created === 'string' ? t.created : '',
  }));

  const budget: BudgetItem[] = rawBudget.map((b) => ({
    id: String(b.id ?? ''),
    item: String(b.item ?? ''),
    category: typeof b.category === 'string' ? b.category : '',
    estimated: Number(b.estimated) || 0,
    actual: Number(b.actual) || 0,
    paid: Boolean(b.paid),
  }));

  return { tasks, budget };
}

/** Delete an expired or unregistered push token document from Firestore. */
export async function deletePushTokenDoc(
  creds: ServiceAccountCredentials,
  accessToken: string,
  docPath: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/projects/${creds.project_id}/databases/(default)/documents/${docPath}`;
  await fetchImpl(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => {});
}

/** Dispatch a Web Push notification via the FCM HTTP v1 API. */
export async function sendFcmNotification(
  creds: ServiceAccountCredentials,
  accessToken: string,
  msg: FcmOutgoingMessage,
  fetchImpl: typeof fetch = fetch,
): Promise<'sent' | 'unregistered' | 'failed'> {
  const url = `https://fcm.googleapis.com/v1/projects/${creds.project_id}/messages:send`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        token: msg.token,
        notification: {
          title: msg.title,
          body: msg.body,
        },
        data: {
          ...msg.data,
          url: msg.link,
        },
        webpush: {
          notification: {
            icon: '/icon-192.png',
            badge: '/notification-badge.png',
          },
          fcm_options: {
            link: msg.link,
          },
        },
      },
    }),
  });

  if (res.ok) return 'sent';
  const errText = await res.text().catch(() => '');
  if (res.status === 404 || res.status === 410 || errText.includes('UNREGISTERED')) {
    return 'unregistered';
  }
  return 'failed';
}
