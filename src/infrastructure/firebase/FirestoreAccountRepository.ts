import {
  connectPlanSpace,
  createPlanSpace,
  overwritePlanSpace,
  planSpaceStatus,
  userPlanPaths,
} from './FirestorePlanSpace';
import { getDoc, setDoc, deleteField } from 'firebase/firestore';
import type {
  AccountConnection,
  AccountHandlers,
  AccountPlanStatus,
  AccountRepository,
} from '@domain/repositories/AccountRepository';
import type { PlanState } from '@domain/entities/types';

/** Firestore-backed private plan at `users/{uid}`. */
export class FirestoreAccountRepository implements AccountRepository {
  status(uid: string): Promise<AccountPlanStatus> {
    return planSpaceStatus(userPlanPaths(uid));
  }

  create(uid: string, seed: PlanState): Promise<'created' | 'exists'> {
    return createPlanSpace(userPlanPaths(uid), seed);
  }

  connect(uid: string, handlers: AccountHandlers): Promise<AccountConnection> {
    return connectPlanSpace(userPlanPaths(uid), handlers);
  }

  async getActiveRoom(uid: string): Promise<string | null> {
    const snap = await getDoc(userPlanPaths(uid).root);
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data?.activeRoomId === 'string' && data.activeRoomId ? data.activeRoomId : null;
  }

  async setActiveRoom(uid: string, roomId: string | null): Promise<void> {
    const paths = userPlanPaths(uid);
    if (roomId) {
      await setDoc(paths.root, { activeRoomId: roomId }, { merge: true });
    } else {
      await setDoc(paths.root, { activeRoomId: deleteField() }, { merge: true });
    }
  }

  async saveCloudPlan(uid: string, state: PlanState): Promise<void> {
    await overwritePlanSpace(userPlanPaths(uid), state);
  }
}
