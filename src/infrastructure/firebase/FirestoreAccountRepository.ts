import {
  connectPlanSpace,
  createPlanSpace,
  overwritePlanSpace,
  planSpaceStatus,
  userPlanPaths,
} from './FirestorePlanSpace';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './config';
import type {
  AccountConnection,
  AccountHandlers,
  AccountPlanStatus,
  AccountRepository,
  AccountUser,
  SharedPlanInvite,
} from '@domain/repositories/AccountRepository';
import type { PlanState } from '@domain/entities/types';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function inviteDocId(ownerUid: string, email: string): string {
  return `${ownerUid}__${email.replace(/[^a-z0-9@._+-]/g, '_')}`;
}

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

  async getInvitedEmails(uid: string): Promise<string[]> {
    const snap = await getDoc(userPlanPaths(uid).root);
    if (!snap.exists()) return [];
    const list = snap.data()?.invitedEmails;
    if (!Array.isArray(list)) return [];
    return list
      .filter((item): item is string => typeof item === 'string')
      .map(normalizeEmail)
      .filter(Boolean);
  }

  async addInvitedEmail(owner: AccountUser, rawEmail: string): Promise<string[]> {
    const email = normalizeEmail(rawEmail);
    if (!EMAIL_RE.test(email) || email.length > 254) {
      throw new Error('invalid-email');
    }
    if (owner.email && email === normalizeEmail(owner.email)) {
      throw new Error('self-invite');
    }
    const paths = userPlanPaths(owner.uid);
    await setDoc(paths.root, { invitedEmails: arrayUnion(email) }, { merge: true });
    await setDoc(doc(db, 'invites', inviteDocId(owner.uid, email)), {
      ownerUid: owner.uid,
      ownerName: (owner.displayName || owner.email || 'Partner').slice(0, 100),
      ownerEmail: normalizeEmail(owner.email || '').slice(0, 254),
      invitedEmail: email,
      createdAt: serverTimestamp(),
    });
    return this.getInvitedEmails(owner.uid);
  }

  async removeInvitedEmail(ownerUid: string, rawEmail: string): Promise<string[]> {
    const email = normalizeEmail(rawEmail);
    if (!email) return this.getInvitedEmails(ownerUid);
    const paths = userPlanPaths(ownerUid);
    await setDoc(paths.root, { invitedEmails: arrayRemove(email) }, { merge: true });
    await deleteDoc(doc(db, 'invites', inviteDocId(ownerUid, email))).catch(() => {});
    return this.getInvitedEmails(ownerUid);
  }

  async listReceivedInvites(rawEmail: string): Promise<SharedPlanInvite[]> {
    const email = normalizeEmail(rawEmail);
    if (!email) return [];
    const q = query(collection(db, 'invites'), where('invitedEmail', '==', email));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ownerUid = typeof data.ownerUid === 'string' ? data.ownerUid : '';
        const ownerName = typeof data.ownerName === 'string' ? data.ownerName : '';
        const ownerEmail = typeof data.ownerEmail === 'string' ? data.ownerEmail : '';
        const invitedEmail = typeof data.invitedEmail === 'string' ? data.invitedEmail : email;
        if (!ownerUid || ownerEmail === email) return null;
        return { id: d.id, ownerUid, ownerName, ownerEmail, invitedEmail };
      })
      .filter((x): x is SharedPlanInvite => x !== null);
  }
}
