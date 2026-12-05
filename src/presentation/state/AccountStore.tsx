import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { PlanState } from '@domain/entities/types';
import type {
  AccountConnection,
  AccountHandlers,
  AccountUser,
} from '@domain/repositories/AccountRepository';
import type { UserRole, UserStatus } from '@domain/entities/user';
import { decideAccountMigration } from '@application/use-cases/accountMigration';
import { blankState } from '@application/use-cases/data';
import { firebaseEnabled } from '@infrastructure/firebase/env';
import {
  PlanBackupRepository,
  type PlanBackupMeta,
} from '@infrastructure/persistence/PlanBackupRepository';
import { planRepository } from '@infrastructure/persistence/LocalStoragePlanRepository';
import {
  recordUserLogin,
  registerUser,
  type RegisterResponse,
} from '@infrastructure/api/AuthApiRepository';
import { usePlan } from '@presentation/state/PlanStore';

export type AccountStatus =
  | 'loading'
  | 'signedOut'
  | 'signingIn'
  | 'migrating'
  | 'connected'
  | 'paused'
  | 'pendingApproval'
  | 'rejected'
  | 'disabled'
  | 'error';

export type AccountError =
  | 'invalidCredentials'
  | 'emailExists'
  | 'tooManyRequests'
  | 'wrongCurrentPassword'
  | 'weakPassword'
  | 'samePassword'
  | 'network'
  | 'backupFailed'
  | 'cloudIncomplete'
  | 'permission'
  | 'configuration'
  | 'generic';

export interface AccountContextValue {
  enabled: boolean;
  status: AccountStatus;
  user: AccountUser | null;
  error: AccountError | null;
  connection: AccountConnection | null;
  connectionNeedsHydration: boolean;
  backups: PlanBackupMeta[];
  activeRoomId: string | null;
  pendingUsersCount: number;
  signIn(email: string, password: string, local: PlanState): Promise<void>;
  register(displayName: string, email: string, password: string): Promise<RegisterResponse>;
  sendPasswordReset(email: string): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  signOut(): Promise<void>;
  clearAuthStatus(): void;
  retry(local: PlanState): Promise<void>;
  pause(): void;
  resume(local: PlanState): Promise<void>;
  registerRemoteState(fn: ((state: PlanState) => void) | null): void;
  restoreBackup(key: string): PlanState | null;
  deleteBackup(key: string): void;
  saveToCloud(state: PlanState): Promise<boolean>;
  setActiveRoom(roomId: string | null): Promise<void>;
}

const AccountContext = createContext<AccountContextValue | null>(null);
const backups = new PlanBackupRepository();

async function loadAccount() {
  const [firebase, repository] = await Promise.all([
    import('@infrastructure/firebase/config'),
    import('@infrastructure/firebase/FirestoreAccountRepository'),
  ]);
  return { firebase, repo: new repository.FirestoreAccountRepository() };
}

function blockedStatusFromUserStatus(status: UserStatus): AccountStatus | null {
  if (status === 'pending') return 'pendingApproval';
  if (status === 'rejected') return 'rejected';
  if (status === 'disabled') return 'disabled';
  return null;
}

function mapAuthError(error: unknown): AccountError {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : error instanceof Error
        ? error.message
        : '';

  if (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found') ||
    code.includes('invalid-email')
  ) {
    return 'invalidCredentials';
  }
  if (code.includes('email_exists') || code.includes('email-already-in-use')) {
    return 'emailExists';
  }
  if (code.includes('too-many-requests')) return 'tooManyRequests';
  if (code.includes('weak-password') || code.includes('weak_password')) return 'weakPassword';
  if (code.includes('network')) return 'network';
  if (code.includes('permission-denied')) return 'permission';

  const configuration =
    code.includes('unauthorized-domain') ||
    code.includes('operation-not-allowed') ||
    code.includes('argument-error') ||
    code.includes('invalid-api-key') ||
    code.includes('configuration-not-found');
  console.error('[account]', code || error);
  return configuration ? 'configuration' : 'generic';
}

function hasAnyPlanContent(state: PlanState): boolean {
  return (
    state.vendors.length > 0 ||
    state.budget.length > 0 ||
    state.tasks.length > 0 ||
    state.seserahan.length > 0 ||
    state.shopping.length > 0 ||
    state.contacts.length > 0 ||
    (state.guests ?? []).length > 0 ||
    (state.notes ?? []).length > 0 ||
    (state.trash ?? []).length > 0 ||
    Boolean(state.wedding.date) ||
    Boolean(state.wedding.venue) ||
    Number(state.wedding.budget) > 0 ||
    Boolean(state.wedding.avatar1) ||
    Boolean(state.wedding.avatar2) ||
    (state.wedding.p1 !== '' && state.wedding.p1 !== 'Partner 1') ||
    (state.wedding.p2 !== '' && state.wedding.p2 !== 'Partner 2')
  );
}

export function AccountProvider({
  children,
  override,
}: {
  children: ReactNode;
  override?: Partial<AccountContextValue>;
}) {
  const { state: localState, setState: setLocalState, hydrated: planHydrated } = usePlan();
  const localStateRef = useRef(localState);
  localStateRef.current = localState;
  const setLocalStateRef = useRef(setLocalState);
  setLocalStateRef.current = setLocalState;
  const planHydratedRef = useRef(planHydrated);
  planHydratedRef.current = planHydrated;

  const [status, setStatus] = useState<AccountStatus>(
    override?.status ?? (firebaseEnabled ? 'loading' : 'signedOut'),
  );
  const [user, setUser] = useState<AccountUser | null>(override?.user ?? null);
  const [error, setError] = useState<AccountError | null>(override?.error ?? null);
  const [connection, setConnection] = useState<AccountConnection | null>(null);
  const [connectionNeedsHydration, setConnectionNeedsHydration] = useState(false);
  const [backupList, setBackupList] = useState(() => backups.list());
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [pendingUsersCount, setPendingUsersCount] = useState(0);

  const remoteHandlerRef = useRef<((state: PlanState) => void) | null>(null);
  const lastRemoteRef = useRef<PlanState | null>(null);
  const connectionRef = useRef<AccountConnection | null>(null);
  const userRef = useRef<AccountUser | null>(override?.user ?? null);
  const generationRef = useRef(0);
  const pausedRef = useRef(false);
  const initializingRef = useRef<string | null>(null);
  const pendingAuthAccountRef = useRef<AccountUser | null>(null);

  const disconnect = useCallback(() => {
    connectionRef.current?.disconnect();
    connectionRef.current = null;
    lastRemoteRef.current = null;
    setConnection(null);
    setConnectionNeedsHydration(false);
  }, []);

  const clearLocalSessionPlan = useCallback(() => {
    backups.clearProvenance();
    planRepository.clear();
    setLocalStateRef.current((prev) => blankState(prev.settings));
  }, []);

  const connect = useCallback(
    async (
      account: AccountUser,
      shouldHydrate: boolean,
      generation: number,
    ): Promise<void> => {
      const { repo } = await loadAccount();
      if (generation !== generationRef.current || pausedRef.current) return;

      let firstSnapshot = true;
      let pendingState: PlanState | null = null;
      let connected: AccountConnection | null = null;
      const applySnapshot = (state: PlanState) => {
        if (generation !== generationRef.current || pausedRef.current) return;
        const isFirst = firstSnapshot;
        if (isFirst) {
          firstSnapshot = false;
          if (!backups.setProvenance(account.uid, state)) {
            disconnect();
            setError('backupFailed');
            setStatus('error');
            return;
          }
        }
        if (shouldHydrate || !isFirst) {
          lastRemoteRef.current = state;
          remoteHandlerRef.current?.(state);
        }
        setStatus('connected');
      };
      const handlers: AccountHandlers = {
        onState: (state) => {
          if (!connected) {
            pendingState = state;
            return;
          }
          applySnapshot(state);
        },
        onError: (reason) => {
          if (generation !== generationRef.current) return;
          setError(mapAuthError(reason));
          setStatus('error');
        },
      };
      connected = await repo.connect(account.uid, handlers);
      if (generation !== generationRef.current || pausedRef.current) {
        connected.disconnect();
        return;
      }
      connectionRef.current = connected;
      setConnectionNeedsHydration(shouldHydrate);
      setConnection(connected);
      if (pendingState) {
        const state = pendingState;
        pendingState = null;
        applySnapshot(state);
      }
    },
    [disconnect],
  );

  const initialize = useCallback(
    async (account: AccountUser, local: PlanState): Promise<void> => {
      const blocked = blockedStatusFromUserStatus(account.status);
      if (blocked) {
        ++generationRef.current;
        initializingRef.current = null;
        disconnect();
        userRef.current = null;
        setUser(null);
        setActiveRoomId(null);
        setPendingUsersCount(0);
        setError(null);
        setStatus(blocked);
        const { firebase } = await loadAccount();
        await firebase.signOutUser().catch(() => {});
        return;
      }

      if (initializingRef.current === account.uid) return;
      initializingRef.current = account.uid;
      const generation = ++generationRef.current;
      disconnect();
      setUser(account);
      userRef.current = account;
      setStatus(pausedRef.current ? 'paused' : 'migrating');
      setError(null);

      try {
        const { firebase, repo } = await loadAccount();
        if (generation !== generationRef.current) return;

        const idToken = await firebase.getCurrentIdToken();
        if (idToken) {
          void recordUserLogin(idToken);
        }

        if (repo.getActiveRoom) {
          const storedRoom = await repo.getActiveRoom(account.uid);
          if (generation === generationRef.current) {
            setActiveRoomId(storedRoom);
          }
        }

        const knownLocalMirror = backups.matchesProvenance(account.uid, local);
        let cloudStatus = await repo.status(account.uid);
        if (generation !== generationRef.current) return;
        let decision = decideAccountMigration(cloudStatus, knownLocalMirror);

        if (decision === 'seed') {
          const outcome = await repo.create(account.uid, local);
          if (generation !== generationRef.current) return;
          if (outcome === 'created') {
            if (!pausedRef.current) await connect(account, false, generation);
            else setStatus('paused');
            return;
          }

          cloudStatus = await repo.status(account.uid);
          if (generation !== generationRef.current) return;
          decision = decideAccountMigration(cloudStatus, knownLocalMirror);
        }

        if (decision === 'waitForInitialization') {
          setError('cloudIncomplete');
          setStatus('error');
          return;
        }

        if (decision === 'backupThenHydrate' && hasAnyPlanContent(local)) {
          const result = backups.saveBeforeCloud(account.uid, local);
          setBackupList(backups.list());
          if (!result.ok) {
            setError('backupFailed');
            setStatus('error');
            return;
          }
        }

        if (!pausedRef.current) await connect(account, true, generation);
        else setStatus('paused');
      } catch (reason) {
        if (generation !== generationRef.current) return;
        setError(mapAuthError(reason));
        setStatus('error');
      } finally {
        if (generation === generationRef.current && initializingRef.current === account.uid) {
          initializingRef.current = null;
        }
      }
    },
    [connect, disconnect],
  );

  // Subscribe to Firebase Auth state (skipped when override is provided in tests).
  useEffect(() => {
    if (!firebaseEnabled || override) return;
    let unsubscribe: (() => void) | undefined;
    let alive = true;
    void loadAccount()
      .then(({ firebase }) => {
        if (!alive) return;
        unsubscribe = firebase.subscribeAuth((account) => {
          if (!alive) return;
          if (!account) {
            ++generationRef.current;
            initializingRef.current = null;
            pendingAuthAccountRef.current = null;
            disconnect();
            userRef.current = null;
            setUser(null);
            setPendingUsersCount(0);
            setError(null);
            setStatus((prev) =>
              prev === 'pendingApproval' || prev === 'rejected' || prev === 'disabled'
                ? prev
                : 'signedOut',
            );
            return;
          }
          if (
            userRef.current?.uid === account.uid &&
            (connectionRef.current || pausedRef.current)
          ) {
            userRef.current = account;
            setUser(account);
            return;
          }
          if (!planHydratedRef.current) {
            pendingAuthAccountRef.current = account;
            return;
          }
          void initialize(account, localStateRef.current);
        });
      })
      .catch((reason) => {
        if (!alive) return;
        setError(mapAuthError(reason));
        setStatus('error');
      });
    const generation = generationRef;
    return () => {
      alive = false;
      unsubscribe?.();
      ++generation.current;
      disconnect();
    };
  }, [disconnect, initialize, override]);

  // Real-time `userProfiles/{uid}` listener for immediate role/status enforcement.
  useEffect(() => {
    if (!firebaseEnabled || override || !user || user.status !== 'active') return;
    let unsubProfile: (() => void) | undefined;
    let alive = true;
    const activeUid = user.uid;
    const currentRole: UserRole = user.role;
    const currentStatus: UserStatus = user.status;

    void loadAccount().then(({ firebase }) => {
      if (!alive) return;
      unsubProfile = firebase.subscribeUserProfile(activeUid, (profile) => {
        if (!alive || !profile) return;
        if (profile.status !== currentStatus || profile.role !== currentRole) {
          const immediateBlocked = blockedStatusFromUserStatus(profile.status);
          if (immediateBlocked) {
            ++generationRef.current;
            initializingRef.current = null;
            disconnect();
            clearLocalSessionPlan();
            userRef.current = null;
            setUser(null);
            setActiveRoomId(null);
            setPendingUsersCount(0);
            setStatus(immediateBlocked);
            void firebase.signOutUser().catch(() => {});
            return;
          }
          void firebase
            .refreshCurrentAccountUser()
            .then((refreshed) => {
              if (!alive) return;
              const blocked = refreshed ? blockedStatusFromUserStatus(refreshed.status) : null;
              if (blocked) {
                ++generationRef.current;
                initializingRef.current = null;
                disconnect();
                clearLocalSessionPlan();
                userRef.current = null;
                setUser(null);
                setActiveRoomId(null);
                setPendingUsersCount(0);
                setStatus(blocked);
                void firebase.signOutUser().catch(() => {});
                return;
              }
              if (refreshed) {
                userRef.current = refreshed;
                setUser(refreshed);
              }
            })
            .catch(() => {
              if (!alive) return;
              ++generationRef.current;
              initializingRef.current = null;
              disconnect();
              clearLocalSessionPlan();
              userRef.current = null;
              setUser(null);
              setActiveRoomId(null);
              setPendingUsersCount(0);
              setStatus('signedOut');
              void firebase.signOutUser().catch(() => {});
            });
        }
      });
    });

    return () => {
      alive = false;
      unsubProfile?.();
    };
  }, [clearLocalSessionPlan, disconnect, override, user]);

  // Live pending-approval badge counter for active admin users.
  useEffect(() => {
    if (!firebaseEnabled || override || user?.role !== 'admin' || status !== 'connected') {
      if (!override) setPendingUsersCount(0);
      return;
    }
    let unsub: (() => void) | undefined;
    let alive = true;
    void loadAccount().then(({ firebase }) => {
      if (!alive) return;
      unsub = firebase.subscribePendingUsersCount((count) => {
        if (alive) setPendingUsersCount(count);
      });
    });
    return () => {
      alive = false;
      unsub?.();
    };
  }, [override, status, user?.role]);

  const signIn = useCallback(
    async (email: string, password: string, local: PlanState) => {
      if (!firebaseEnabled || status === 'signingIn' || status === 'migrating') return;
      setStatus('signingIn');
      setError(null);
      try {
        const { firebase } = await loadAccount();
        const account = await firebase.signInWithEmail(email, password);
        const blocked = blockedStatusFromUserStatus(account.status);
        if (blocked) {
          await firebase.signOutUser().catch(() => {});
          setStatus(blocked);
          return;
        }
        if (!connectionRef.current && initializingRef.current !== account.uid) {
          await initialize(account, local);
        }
      } catch (reason) {
        const code =
          reason && typeof reason === 'object' && 'code' in reason
            ? String((reason as { code?: unknown }).code)
            : '';
        if (code.includes('user-disabled')) {
          setStatus('disabled');
          setError(null);
          return;
        }
        setError(mapAuthError(reason));
        setStatus(userRef.current ? 'error' : 'signedOut');
      }
    },
    [initialize, status],
  );

  const register = useCallback(
    async (displayName: string, email: string, password: string): Promise<RegisterResponse> => {
      return registerUser({ displayName, email, password });
    },
    [],
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<void> => {
    if (!firebaseEnabled) return;
    const { firebase } = await loadAccount();
    await firebase.sendPasswordReset(email);
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      if (!firebaseEnabled) return;
      const { firebase } = await loadAccount();
      await firebase.changeUserPassword(currentPassword, newPassword);
    },
    [],
  );

  const signOutAccount = useCallback(async () => {
    const signingOutUid = userRef.current?.uid ?? null;
    ++generationRef.current;
    initializingRef.current = null;
    disconnect();
    clearLocalSessionPlan();
    try {
      if (signingOutUid) {
        let pushToken: string | null = null;
        try {
          pushToken = localStorage.getItem('evermore.v2.pushToken');
        } catch {
          pushToken = null;
        }
        const { unregisterPushToken } = await import('@infrastructure/firebase/messaging');
        await unregisterPushToken(
          pushToken,
          { accountUid: signingOutUid, roomId: null },
          false,
        ).catch(() => {});
      }
      const { firebase } = await loadAccount();
      await firebase.signOutUser();
    } finally {
      userRef.current = null;
      setUser(null);
      setActiveRoomId(null);
      setPendingUsersCount(0);
      setError(null);
      setStatus('signedOut');
    }
  }, [clearLocalSessionPlan, disconnect]);

  const clearAuthStatus = useCallback(() => {
    setError(null);
    setStatus('signedOut');
  }, []);

  const retry = useCallback(
    async (local: PlanState) => {
      if (!userRef.current) {
        setStatus('signedOut');
        setError(null);
        return;
      }
      await initialize(userRef.current, local);
    },
    [initialize],
  );

  const pause = useCallback(() => {
    if (pausedRef.current) return;
    pausedRef.current = true;
    ++generationRef.current;
    initializingRef.current = null;
    disconnect();
    if (userRef.current) setStatus('paused');
  }, [disconnect]);

  const resume = useCallback(
    async (local: PlanState) => {
      pausedRef.current = false;
      if (!userRef.current) return;
      await initialize(userRef.current, local);
    },
    [initialize],
  );

  const registerRemoteState = useCallback((fn: ((state: PlanState) => void) | null) => {
    remoteHandlerRef.current = fn;
    if (fn && lastRemoteRef.current) fn(lastRemoteRef.current);
  }, []);

  const restoreBackup = useCallback((key: string) => backups.load(key), []);

  const deleteBackup = useCallback((key: string) => {
    backups.delete(key);
    setBackupList(backups.list());
  }, []);

  useEffect(() => {
    if (!planHydrated) return;
    const pending = pendingAuthAccountRef.current;
    if (!pending) return;
    pendingAuthAccountRef.current = null;
    if (
      userRef.current?.uid === pending.uid &&
      (connectionRef.current || pausedRef.current)
    ) {
      return;
    }
    void initialize(pending, localStateRef.current);
  }, [initialize, planHydrated]);

  const saveToCloud = useCallback(async (state: PlanState): Promise<boolean> => {
    if (!userRef.current) return false;
    try {
      const { repo } = await loadAccount();
      if (repo.saveCloudPlan) {
        await repo.saveCloudPlan(userRef.current.uid, state);
        backups.setProvenance(userRef.current.uid, state);
        return true;
      }
      return false;
    } catch (e) {
      console.error('[account] saveToCloud failed', e);
      return false;
    }
  }, []);

  const updateActiveRoom = useCallback(async (roomId: string | null): Promise<void> => {
    setActiveRoomId(roomId);
    if (!userRef.current) return;
    try {
      const { repo } = await loadAccount();
      if (repo.setActiveRoom) {
        await repo.setActiveRoom(userRef.current.uid, roomId);
      }
    } catch (e) {
      console.warn('[account] setActiveRoom failed', e);
    }
  }, []);

  const baseValue: AccountContextValue = {
    enabled: firebaseEnabled,
    status,
    user,
    error,
    connection,
    connectionNeedsHydration,
    backups: backupList,
    activeRoomId,
    pendingUsersCount,
    signIn,
    register,
    sendPasswordReset,
    changePassword,
    signOut: signOutAccount,
    clearAuthStatus,
    retry,
    pause,
    resume,
    registerRemoteState,
    restoreBackup,
    deleteBackup,
    saveToCloud,
    setActiveRoom: updateActiveRoom,
  };

  return (
    <AccountContext.Provider value={override ? { ...baseValue, ...override } : baseValue}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount must be used within an AccountProvider');
  return value;
}
