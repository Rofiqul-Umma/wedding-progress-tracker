import type { PlanState } from '@domain/entities/types';
import type { UserRole, UserStatus } from '@domain/entities/user';

/** Authenticated Evermore account profile + RBAC claims. */
export interface AccountUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: UserRole;
  status: UserStatus;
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

/** Private per-user cloud-plan port. */
export interface AccountRepository {
  status(uid: string): Promise<AccountPlanStatus>;
  create(uid: string, seed: PlanState): Promise<'created' | 'exists'>;
  connect(uid: string, handlers: AccountHandlers): Promise<AccountConnection>;
  getActiveRoom?(uid: string): Promise<string | null>;
  setActiveRoom?(uid: string, roomId: string | null): Promise<void>;
  saveCloudPlan?(uid: string, state: PlanState): Promise<void>;
}
