import { useEffect, useRef } from 'react';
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
 * prevents account and room snapshots from ever hydrating or saving together.
 */
export function SyncCoordinator() {
  const { state, setState } = usePlan();
  const room = useRoom();
  const account = useAccount();
  const {
    status: roomStatus,
    roomId: activeRoomId,
    connection: roomConnection,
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
    registerRemoteState: registerAccountState,
    pause,
    resume,
  } = account;
  const stateRef = useRef(state);
  stateRef.current = state;

  const owner = selectSyncOwner(roomStatus, accountStatus);
  const roomOwns = owner === 'room';
  const previousOwner = useRef<SyncOwner>('local');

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
    registerRoomState(owner === 'room' ? setState : null);
    registerAccountState(owner === 'account' ? setState : null);
    return () => {
      registerRoomState(null);
      registerAccountState(null);
    };
  }, [owner, registerAccountState, registerRoomState, setState]);

  useEffect(() => {
    if (owner === 'room') roomConnection?.save(state);
    if (owner === 'account') accountConnection?.save(state);
  }, [accountConnection, owner, roomConnection, state]);

  // Keep collaborator presence name in sync with Google user display name or partner name
  useEffect(() => {
    if (roomStatus === 'connected') {
      const preferred = accountUser?.displayName || state.wedding.p1 || undefined;
      if (preferred) updateCollaboratorName(preferred);
    }
  }, [accountUser?.displayName, roomStatus, state.wedding.p1, updateCollaboratorName]);

  // Keep Google account's active room link synchronized when connected to a room
  useEffect(() => {
    if (roomStatus === 'connected' && activeRoomId && accountUser) {
      if (accountActiveRoomId !== activeRoomId) {
        void setAccountActiveRoom(activeRoomId);
      }
    }
  }, [accountActiveRoomId, accountUser, activeRoomId, roomStatus, setAccountActiveRoom]);

  // Auto-reconnect to the account's active room on cold load if no ?room= is in the URL
  const didAutoJoin = useRef(false);
  useEffect(() => {
    if (didAutoJoin.current) return;
    if (accountStatus === 'connected' && roomStatus === 'idle' && accountActiveRoomId) {
      const hasUrlRoom =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).has('room');
      if (!hasUrlRoom) {
        didAutoJoin.current = true;
        const name = accountUser?.displayName || stateRef.current.wedding.p1 || undefined;
        void joinRoom(accountActiveRoomId, pause, name).then((ok) => {
          if (!ok) {
            void setAccountActiveRoom(null);
          }
        });
      }
    }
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
