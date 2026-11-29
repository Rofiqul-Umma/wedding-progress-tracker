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
  RoomConnection,
  RoomHandlers,
  Me,
  Peer,
} from '@domain/repositories/RoomRepository';
import { firebaseEnabled } from '@infrastructure/firebase/env';
import { setCanonicalUrl } from '@presentation/lib/backDismiss';
import { copyRoomLink } from '@presentation/lib/share';

export type RoomStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type RoomError = 'notFound' | 'generic';

export interface RoomContextValue {
  /** Whether firebase is configured — gates all room UI. */
  enabled: boolean;
  status: RoomStatus;
  roomId: string | null;
  peers: Peer[];
  error: RoomError | null;
  createRoom: (seed: PlanState, beforeConnect?: () => void, preferredName?: string) => Promise<string | null>;
  join: (roomId: string, beforeConnect?: () => void, preferredName?: string) => Promise<boolean>;
  leave: () => void;
  updateCollaboratorName: (name: string) => void;
  /** Copy the shareable room URL to the clipboard. */
  copyLink: () => Promise<boolean>;
  /** The live connection, or null when not in a room (used by the sync bridge). */
  connection: RoomConnection | null;
  /** Whether the current connection must hydrate PlanStore from remote before saving local state. */
  connectionNeedsHydration: boolean;
  /** Register the bridge's remote-state sink (or null to unregister). */
  registerRemoteState: (fn: ((s: PlanState) => void) | null) => void;
  /** Increments when an attachment was too large to sync (for a toast). */
  attachmentNotice: number;
}

const RoomContext = createContext<RoomContextValue | null>(null);

const NAMES = ['Rose', 'Ivy', 'Sky', 'Fern', 'Wren', 'Sol', 'Bay', 'Dove', 'Jun', 'Lux'];
const COLORS = [
  '#B24C63', '#3A7CA5', '#C08A2E', '#4C956C',
  '#8E5572', '#2A9D8F', '#E76F51', '#5B7DB1',
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function identity(uid: string, preferredName?: string): Me {
  const h = hash(uid);
  const name = preferredName?.trim() || NAMES[h % NAMES.length];
  return { clientId: uid, name: name.slice(0, 64), color: COLORS[h % COLORS.length] };
}

function setRoomParam(roomId: string | null): void {
  const url = new URL(window.location.href);
  if (roomId) url.searchParams.set('room', roomId);
  else url.searchParams.delete('room');
  // Not a bare `replaceState`: this only ever runs from inside Settings, i.e.
  // while a back-dismissable history entry is current. Routing it through
  // backDismiss keeps the room id on the address bar after that entry is popped
  // — otherwise "Copy link" would silently lose it.
  setCanonicalUrl(url.toString());
}

/** Loads the firebase-backed room modules (kept out of the main bundle). */
async function loadRoom() {
  const [{ requireAuthenticatedUid }, { FirestoreRoomRepository }] = await Promise.all([
    import('@infrastructure/firebase/config'),
    import('@infrastructure/firebase/FirestoreRoomRepository'),
  ]);
  return { requireAuthenticatedUid, repo: new FirestoreRoomRepository() };
}

/**
 * Owns the collaborative-room lifecycle: authenticated identity, connection,
 * presence, and the `?room=` URL. It never touches PlanState — the SyncCoordinator
 * bridge relays remote snapshots into the plan store and local edits back out.
 */
export function RoomProvider({
  children,
  override,
}: {
  children: ReactNode;
  override?: Partial<RoomContextValue>;
}) {
  const [status, setStatus] = useState<RoomStatus>(override?.status ?? 'idle');
  const [roomId, setRoomId] = useState<string | null>(override?.roomId ?? null);
  const [peers, setPeers] = useState<Peer[]>(override?.peers ?? []);
  const [error, setError] = useState<RoomError | null>(override?.error ?? null);
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const [connectionNeedsHydration, setConnectionNeedsHydration] = useState(false);
  const [attachmentNotice, setAttachmentNotice] = useState(0);

  const remoteHandlerRef = useRef<((s: PlanState) => void) | null>(null);
  const lastRemoteRef = useRef<PlanState | null>(null);
  const connectionRef = useRef<RoomConnection | null>(null);
  const currentUidRef = useRef<string | null>(null);
  const preferredNameRef = useRef<string | undefined>(undefined);
  const generationRef = useRef(0);
  const busyRef = useRef(false);

  const updateCollaboratorName = useCallback((name: string) => {
    preferredNameRef.current = name;
    if (connectionRef.current?.updateIdentity && currentUidRef.current) {
      connectionRef.current.updateIdentity(identity(currentUidRef.current, name));
    }
  }, []);

  const registerRemoteState = useCallback((fn: ((s: PlanState) => void) | null) => {
    remoteHandlerRef.current = fn;
    if (fn && lastRemoteRef.current) fn(lastRemoteRef.current);
  }, []);

  const handlers = useCallback(
    (gen: number): RoomHandlers => ({
      onState: (s) => {
        if (gen !== generationRef.current) return;
        lastRemoteRef.current = s;
        remoteHandlerRef.current?.(s);
      },
      onPeers: (nextPeers) => {
        if (gen !== generationRef.current) return;
        setPeers(nextPeers);
      },
      onError: (e) => {
        console.error('[room]', e);
        if (gen !== generationRef.current) return;
        setError('generic');
        setStatus('error');
      },
      onAttachmentTooLarge: () => setAttachmentNotice((n) => n + 1),
    }),
    [],
  );

  const beginConnection = useCallback(
    (conn: RoomConnection, id: string, needsHydration: boolean) => {
      connectionRef.current = conn;
      setConnectionNeedsHydration(needsHydration);
      setConnection(conn);
      setRoomId(id);
      setRoomParam(id);
      setStatus('connected');
      setError(null);
    },
    [],
  );

  const createRoom = useCallback(
    async (
      seed: PlanState,
      beforeConnect?: () => void,
      preferredName?: string,
    ): Promise<string | null> => {
      if (!firebaseEnabled || busyRef.current) return null;
      busyRef.current = true;
      const gen = ++generationRef.current;
      lastRemoteRef.current = null;
      preferredNameRef.current = preferredName;
      beforeConnect?.();
      setStatus('connecting');
      setError(null);
      try {
        const { requireAuthenticatedUid, repo } = await loadRoom();
        const uid = await requireAuthenticatedUid();
        if (gen !== generationRef.current) return null;
        currentUidRef.current = uid;
        const id = await repo.create(seed);
        if (gen !== generationRef.current) return null;
        const conn = await repo.connect(id, handlers(gen), identity(uid, preferredNameRef.current));
        if (gen !== generationRef.current) {
          conn.disconnect();
          return null;
        }
        beginConnection(conn, id, false);
        return id;
      } catch (e) {
        console.error('[room] create failed', e);
        if (gen === generationRef.current) {
          setStatus('error');
          setError('generic');
        }
        return null;
      } finally {
        busyRef.current = false;
      }
    },
    [beginConnection, handlers],
  );

  const join = useCallback(
    async (
      id: string,
      beforeConnect?: () => void,
      preferredName?: string,
    ): Promise<boolean> => {
      if (!firebaseEnabled || busyRef.current) return false;
      busyRef.current = true;
      const gen = ++generationRef.current;
      lastRemoteRef.current = null;
      preferredNameRef.current = preferredName;
      beforeConnect?.();
      setStatus('connecting');
      setError(null);
      try {
        const { requireAuthenticatedUid, repo } = await loadRoom();
        const uid = await requireAuthenticatedUid();
        if (gen !== generationRef.current) return false;
        currentUidRef.current = uid;
        if (!(await repo.exists(id))) {
          if (gen === generationRef.current) {
            setStatus('error');
            setError('notFound');
            setRoomParam(null);
          }
          return false;
        }
        if (gen !== generationRef.current) return false;
        const conn = await repo.connect(id, handlers(gen), identity(uid, preferredNameRef.current));
        if (gen !== generationRef.current) {
          conn.disconnect();
          return false;
        }
        beginConnection(conn, id, true);
        return true;
      } catch (e) {
        console.error('[room] join failed', e);
        if (gen === generationRef.current) {
          setStatus('error');
          setError('generic');
        }
        return false;
      } finally {
        busyRef.current = false;
      }
    },
    [beginConnection, handlers],
  );

  const leave = useCallback(() => {
    ++generationRef.current;
    connectionRef.current?.disconnect();
    connectionRef.current = null;
    currentUidRef.current = null;
    lastRemoteRef.current = null;
    preferredNameRef.current = undefined;
    setConnectionNeedsHydration(false);
    setConnection(null);
    setRoomId(null);
    setPeers([]);
    setStatus('idle');
    setError(null);
    setRoomParam(null);
  }, []);

  const copyLink = useCallback(async (): Promise<boolean> => {
    if (!roomId) return false;
    const res = await copyRoomLink(roomId);
    return res.ok;
  }, [roomId]);

  // Disconnect on unmount.
  useEffect(() => {
    const gen = generationRef;
    return () => {
      ++gen.current;
      connectionRef.current?.disconnect();
    };
  }, []);

  const baseValue: RoomContextValue = {
    enabled: firebaseEnabled,
    status,
    roomId,
    peers,
    error,
    createRoom,
    join,
    leave,
    updateCollaboratorName,
    copyLink,
    connection,
    connectionNeedsHydration,
    registerRemoteState,
    attachmentNotice,
  };

  return (
    <RoomContext.Provider value={override ? { ...baseValue, ...override } : baseValue}>
      {children}
    </RoomContext.Provider>
  );
}

export function useRoom(): RoomContextValue {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used within a RoomProvider');
  return ctx;
}
