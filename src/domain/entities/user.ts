export type UserRole = 'user' | 'admin';

export type UserStatus = 'pending' | 'active' | 'rejected' | 'disabled';

export type AdminAuditAction =
  | 'user_created'
  | 'user_approved'
  | 'user_rejected'
  | 'role_changed'
  | 'user_disabled'
  | 'user_enabled'
  | 'password_reset_sent'
  | 'user_deleted';

/** Directory record stored in `userProfiles/{uid}` and managed by the admin API. */
export interface ManagedUser {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
  lastLoginAt?: string;
}

/** Aggregated counts displayed on the admin dashboard KPI strip. */
export interface UserDirectorySummary {
  total: number;
  pending: number;
  active: number;
  disabled: number;
  rejected: number;
  admins: number;
}

/** Append-only audit entry stored in `adminAuditLogs/{id}`. */
export interface AdminAuditEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  action: AdminAuditAction;
  before?: Partial<Pick<ManagedUser, 'role' | 'status'>>;
  after?: Partial<Pick<ManagedUser, 'role' | 'status'>>;
  note?: string;
  createdAt: string;
}
