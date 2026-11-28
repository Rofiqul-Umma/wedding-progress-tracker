import { initializeApp } from 'firebase/app';
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  EmailAuthProvider,
  getAuth,
  initializeAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  type Auth,
  type User,
} from 'firebase/auth';
import { firebaseConfig } from './env';
import { recordUserLogin } from '@infrastructure/api/AuthApiRepository';
import type { AccountUser } from '@domain/repositories/AccountRepository';
import type { UserRole, UserStatus } from '@domain/entities/user';

/**
 * Firebase singletons. This module statically imports the firebase SDK, so it is
 * only ever loaded via a dynamic `import()` from the account/room layer —
 * keeping the SDK out of the main bundle and out of the offline test/dev graph.
 */
export const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);

function createAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createAuth();

function parseRole(val: unknown): UserRole {
  return val === 'admin' ? 'admin' : 'user';
}

function parseStatus(val: unknown): UserStatus {
  return val === 'active' || val === 'rejected' || val === 'disabled' || val === 'pending'
    ? val
    : 'pending';
}

/** Resolve an authenticated non-anonymous Firebase User into an AccountUser with fresh RBAC claims. */
export async function resolveAccountUser(
  user: User | null,
  forceRefresh = false,
): Promise<AccountUser | null> {
  if (!user || user.isAnonymous) return null;
  let tokenResult = await user.getIdTokenResult(forceRefresh);
  if (tokenResult.claims.status === undefined) {
    const synced = await recordUserLogin(tokenResult.token);
    if (synced.claimsUpdated) {
      tokenResult = await user.getIdTokenResult(true);
    }
  }
  return {
    uid: user.uid,
    displayName: user.displayName ?? '',
    email: user.email ?? '',
    photoURL: user.photoURL ?? '',
    role: parseRole(tokenResult.claims.role),
    status: parseStatus(tokenResult.claims.status),
  };
}

/** Sign in with Email & Password and resolve fresh RBAC claims. */
export async function signInWithEmail(email: string, password: string): Promise<AccountUser> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  const account = await resolveAccountUser(credential.user, true);
  if (!account) {
    throw new Error('auth/invalid-credential');
  }
  return account;
}

/** Send a Firebase password reset email. */
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

/** Re-authenticate with the current password and update to a new password. */
export async function changeUserPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('auth/requires-recent-login');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

/** Sign out without touching local plan storage (AccountStore handles cache isolation). */
export function signOutUser(): Promise<void> {
  return signOut(auth);
}

/** Subscribe to persisted non-anonymous account state with resolved claims. */
export function subscribeAuth(listener: (user: AccountUser | null) => void): () => void {
  let active = true;
  let seq = 0;
  const unsub = onAuthStateChanged(auth, (user) => {
    const currentSeq = ++seq;
    if (!user || user.isAnonymous) {
      listener(null);
      return;
    }
    void resolveAccountUser(user, false)
      .then((account) => {
        if (!active || currentSeq !== seq) return;
        listener(account);
      })
      .catch(() => {
        if (!active || currentSeq !== seq) return;
        listener(null);
      });
  });
  return () => {
    active = false;
    unsub();
  };
}

/** Force-refresh the current user's claims from Firebase Auth. */
export async function refreshCurrentAccountUser(): Promise<AccountUser | null> {
  if (!auth.currentUser) return null;
  return resolveAccountUser(auth.currentUser, true);
}

/** Subscribe to live changes on `userProfiles/{uid}` for instant role/status updates. */
export function subscribeUserProfile(
  uid: string,
  onChange: (profile: { role: UserRole; status: UserStatus; displayName?: string } | null) => void,
  onError?: (err: unknown) => void,
): () => void {
  return onSnapshot(
    doc(db, 'userProfiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      const data = snap.data();
      onChange({
        role: parseRole(data?.role),
        status: parseStatus(data?.status),
        displayName: typeof data?.displayName === 'string' ? data.displayName : undefined,
      });
    },
    onError,
  );
}

/** Subscribe to live count of pending registrations (admin-only). */
export function subscribePendingUsersCount(
  onCount: (count: number) => void,
  onError?: (err: unknown) => void,
): () => void {
  const q = query(collection(db, 'userProfiles'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => onCount(snap.size),
    (err) => onError?.(err),
  );
}

/** Return the active non-anonymous Firebase Auth uid, if signed in. */
export function getCurrentUid(): string | null {
  if (!auth.currentUser || auth.currentUser.isAnonymous) return null;
  return auth.currentUser.uid;
}

/** Wait for auth state and return an active non-anonymous uid, or throw if unauthenticated. */
export async function requireAuthenticatedUid(): Promise<string> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('auth/unauthenticated');
  }
  return user.uid;
}

/** Return a valid Firebase Auth ID token for authenticated API requests. */
export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  await auth.authStateReady();
  if (!auth.currentUser || auth.currentUser.isAnonymous) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}
