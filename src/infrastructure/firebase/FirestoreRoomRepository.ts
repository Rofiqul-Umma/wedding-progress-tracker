import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, requireAuthenticatedUid } from './config';
import {
  connectPlanSpace,
  createPlanSpace,
  planSpaceExists,
  type PlanSpacePaths,
} from './FirestorePlanSpace';
import { summarizePlanDiff } from '@application/use-cases/roomDiff';
import { sendRoomPushNotification } from './messaging';
import type { PlanState, SyncCollectionKey } from '@domain/entities/types';
import type {
  RoomRepository,
  RoomConnection,
  RoomHandlers,
  Me,
  Peer,
} from '@domain/repositories/RoomRepository';

const HEARTBEAT_MS = 20_000;
const STALE_MS = 60_000;
const PUSH_DEBOUNCE_MS = 2_500;

function roomPaths(roomId: string): PlanSpacePaths {
  const root = doc(db, 'rooms', roomId);
  return {
    root,
    collection: (key: SyncCollectionKey) => collection(root, key),
    item: (key: SyncCollectionKey, id: string) => doc(root, key, id),
  };
}

/** Firebase implementation for link-shared collaborative plan rooms. */
export class FirestoreRoomRepository implements RoomRepository {
  async create(seed: PlanState): Promise<string> {
    await requireAuthenticatedUid();
    const roomId = doc(collection(db, 'rooms')).id;
    await createPlanSpace(roomPaths(roomId), seed);
    return roomId;
  }

  async exists(roomId: string): Promise<boolean> {
    return planSpaceExists(roomPaths(roomId));
  }

  async connect(roomId: string, handlers: RoomHandlers, me: Me): Promise<RoomConnection> {
    await requireAuthenticatedUid();

    let currentMe = me;
    let pushTimer: number | undefined;
    const plan = await connectPlanSpace(roomPaths(roomId), {
      ...handlers,
      onLocalWrite: (diff) => {
        const summary = summarizePlanDiff(diff);
        if (!summary) return;
        if (pushTimer !== undefined) window.clearTimeout(pushTimer);
        pushTimer = window.setTimeout(() => {
          pushTimer = undefined;
          void sendRoomPushNotification({
            roomId,
            actorName: currentMe.name,
            page: summary.page,
            itemTitle: summary.itemTitle,
            collection: summary.collection,
          });
        }, PUSH_DEBOUNCE_MS);
      },
    });
    const presenceRef = doc(db, 'rooms', roomId, 'presence', currentMe.clientId);
    const beat = () =>
      void setDoc(
        presenceRef,
        {
          name: currentMe.name.slice(0, 64),
          color: currentMe.color.slice(0, 32),
          lastSeen: serverTimestamp(),
        },
        { merge: true },
      ).catch(handlers.onError);
    beat();
    const heartbeat = window.setInterval(beat, HEARTBEAT_MS);

    let latestPeers: Peer[] = [];
    const emitFreshPeers = () => {
      const now = Date.now();
      handlers.onPeers(latestPeers.filter((peer) => now - peer.lastSeen < STALE_MS));
    };

    const unsubscribePresence = onSnapshot(
      collection(db, 'rooms', roomId, 'presence'),
      (snapshot) => {
        const now = Date.now();
        latestPeers = snapshot.docs.map((entry) => {
          const data = entry.data();
          const ts = data.lastSeen as { toMillis?: () => number } | null;
          const lastSeen = ts?.toMillis ? ts.toMillis() : now;
          return {
            clientId: entry.id,
            name: typeof data.name === 'string' ? data.name : 'Guest',
            color: typeof data.color === 'string' ? data.color : '#888',
            lastSeen,
          };
        });
        emitFreshPeers();
      },
      handlers.onError,
    );
    const expiryTimer = window.setInterval(emitFreshPeers, HEARTBEAT_MS);

    const onUnload = () => void deleteDoc(presenceRef).catch(() => {});
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void deleteDoc(presenceRef).catch(() => {});
      } else if (document.visibilityState === 'visible') {
        beat();
      }
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    document.addEventListener('visibilitychange', onVisibility);

    return {
      save: plan.save,
      updateIdentity(newMe: Me) {
        currentMe = newMe;
        beat();
      },
      disconnect() {
        plan.disconnect();
        unsubscribePresence();
        window.clearInterval(heartbeat);
        window.clearInterval(expiryTimer);
        if (pushTimer !== undefined) window.clearTimeout(pushTimer);
        window.removeEventListener('beforeunload', onUnload);
        window.removeEventListener('pagehide', onUnload);
        document.removeEventListener('visibilitychange', onVisibility);
        void deleteDoc(presenceRef).catch(() => {});
      },
    };
  }
}
