import type { PlanState } from '@domain/entities/types';

/** The non-sensitive profile fields used by account UI. */
export interface AccountUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export interface AccountHandlers {
  onState(state: PlanState): void;
  onError(err: unknown): void;
  onAttachmentTooLarge?(): void;
}

export interface AccountConnection {
  save(next: PlanState): void;
  disconnect(): void;
}

export type AccountPlanStatus = 'missing' | 'pending' | 'ready';

/** An email invitation allowing another Google user to edit an owner's plan. */
export interface SharedPlanInvite {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  invitedEmail: string;
}

/** Private per-user cloud-plan port. */
export interface AccountRepository {
  status(uid: string): Promise<AccountPlanStatus>;
  create(uid: string, seed: PlanState): Promise<'created' | 'exists'>;
  connect(uid: string, handlers: AccountHandlers): Promise<AccountConnection>;
  getActiveRoom?(uid: string): Promise<string | null>;
  setActiveRoom?(uid: string, roomId: string | null): Promise<void>;
  saveCloudPlan?(uid: string, state: PlanState): Promise<void>;
  getInvitedEmails?(uid: string): Promise<string[]>;
  addInvitedEmail?(owner: AccountUser, email: string): Promise<string[]>;
  removeInvitedEmail?(ownerUid: string, email: string): Promise<string[]>;
  listReceivedInvites?(email: string): Promise<SharedPlanInvite[]>;
}
