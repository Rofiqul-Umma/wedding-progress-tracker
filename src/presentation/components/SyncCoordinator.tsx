import { useEffect, useRef, useState } from 'react';
import type { PlanState } from '@domain/entities/types';
import { usePlan } from '@presentation/state/PlanStore';
import { useRoom } from '@presentation/state/RoomStore';
import { useAccount } from '@presentation/state/AccountStore';
import {
  selectSyncOwner,
  shouldResumeAccount,
  type SyncOwner,
} from '@application/use-cases/syncOwner';

/**
 * The only bridge between remote connections and PlanStore. Explicit ownership
 * prevents account and room snapshots from ever hydrating or saving together,
 * and a hydration barrier ensures remote connections never write stale local
 * state back to Firestore before PlanStore commits the remote snapshot.
 */
export function SyncCoordinator() {
  const { state, setState } = usePlan();
  const room = useRoom();
  const account = useAccount();
  const {
    status: roomStatus,
    roomId: activeRoomId,
    connection: roomConnection,
    connectionNeedsHydration: roomNeedsHydration,
    registerRemoteState: registerRoomState,
    updateCollaboratorName,
    join: joinRoom,
  } = room;
  const {
    status: accountStatus,
    user: accountUser,
    activeRoomId: accountActiveRoomId,
    setActiveRoom: setAccountActiveRoom,
    connection: accountConnection,
    connectionNeedsHydration: accountNeedsHydration,
    registerRemoteState: registerAccountState,
    pause,
    resume,
  } = account;
  const stateRef = useRef(state);
  stateRef.current = state;

  const owner = selectSyncOwner(roomStatus, accountStatus);
  const roomOwns = owner === 'room';
  const previousOwner = useRef<SyncOwner>('local');

  const activeConn =
    owner === 'room' ? roomConnection : owner === 'account' ? accountConnection : null;
  const activeNeedsHydration =
    owner === 'room' ? roomNeedsHydration : owner === 'account' ? accountNeedsHydration : false;

  const [hydratedConn, setHydratedConn] = useState<object | null>(null);
  const lastRemoteAppliedRef = useRef<PlanState | null>(null);

  useEffect(() => {
    const previous = previousOwner.current;
    previousOwner.current = owner;
    if (roomOwns) {
      pause();
      return;
    }
    if (shouldResumeAccount(previous, owner)) void resume(stateRef.current);
  }, [owner, pause, resume, roomOwns]);

  useEffect(() => {
    if (!activeConn) {
      lastRemoteAppliedRef.current = null;
      setHydratedConn(null);
    }
  }, [activeConn]);

  useEffect(() => {
    registerRoomState(
      owner === 'room' && roomConnection
        ? (remote) => {
            lastRemoteAppliedRef.current = remote;
            setState(remote);
            setHydratedConn(roomConnection);
          }
        : null,
    );
    registerAccountState(
      owner === 'account' && accountConnection
        ? (remote) => {
            lastRemoteAppliedRef.current = remote;
            setState(remote);
            setHydratedConn(accountConnection);
          }
        : null,
    );
    return () => {
      registerRoomState(null);
      registerAccountState(null);
    };
  }, [
    accountConnection,
    owner,
    registerAccountState,
    registerRoomState,
    roomConnection,
    setState,
  ]);

  useEffect(() => {
    if (!activeConn) return;
    if (activeNeedsHydration && hydratedConn !== activeConn) return;
    if (Object.is(state, lastRemoteAppliedRef.current)) return;
    activeConn.save(state);
  }, [activeConn, activeNeedsHydration, hydratedConn, state]);

  // Keep collaborator presence name in sync with authenticated user's display name
  useEffect(() => {
    if (roomStatus === 'connected') {
      const preferred = accountUser?.displayName || undefined;
      if (preferred) updateCollaboratorName(preferred);
    }
  }, [accountUser?.displayName, roomStatus, updateCollaboratorName]);

  // Keep account's active room link synchronized when connected to a room
  useEffect(() => {
    if (roomStatus === 'connected' && activeRoomId && accountUser) {
      if (accountActiveRoomId !== activeRoomId) {
        void setAccountActiveRoom(activeRoomId);
      }
    }
  }, [accountActiveRoomId, accountUser, activeRoomId, roomStatus, setAccountActiveRoom]);

  // Connect to either a preserved ?room= deep-link or the account's active room once authenticated
  const didAutoJoin = useRef(false);
  useEffect(() => {
    if (accountStatus === 'signedOut') {
      didAutoJoin.current = false;
      return;
    }
    if (didAutoJoin.current) return;
    if (accountStatus !== 'connected' || roomStatus !== 'idle') return;
    const urlRoom =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('room')
        : null;
    const targetRoomId = urlRoom || accountActiveRoomId;
    if (!targetRoomId) return;

    didAutoJoin.current = true;
    const name = accountUser?.displayName || undefined;
    void joinRoom(targetRoomId, pause, name).then((ok) => {
      if (!ok && !urlRoom && accountActiveRoomId === targetRoomId) {
        void setAccountActiveRoom(null);
      }
    });
  }, [
    accountActiveRoomId,
    accountStatus,
    accountUser?.displayName,
    joinRoom,
    pause,
    roomStatus,
    setAccountActiveRoom,
  ]);

  return null;
}
