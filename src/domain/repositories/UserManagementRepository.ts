import type {
  AdminAuditEntry,
  ManagedUser,
  UserDirectorySummary,
  UserRole,
  UserStatus,
} from '@domain/entities/user';

export interface ListUsersParams {
  status?: UserStatus | 'all';
  role?: UserRole | 'all';
  q?: string;
}

export interface ListUsersResult {
  users: ManagedUser[];
  summary: UserDirectorySummary;
}

export interface CreateManagedUserInput {
  displayName: string;
  email: string;
  password?: string;
  sendResetEmail?: boolean;
  role: UserRole;
}

export interface UpdateManagedUserPatch {
  role?: UserRole;
  status?: UserStatus;
  displayName?: string;
  rejectionReason?: string;
}

/** Port for admin user-management and audit-log operations. */
export interface UserManagementRepository {
  listUsers(params?: ListUsersParams): Promise<ListUsersResult>;
  createUser(input: CreateManagedUserInput): Promise<ManagedUser>;
  updateUser(uid: string, patch: UpdateManagedUserPatch): Promise<ManagedUser>;
  deleteUser(uid: string, options?: { purgePlan?: boolean }): Promise<void>;
  sendPasswordReset(uid: string): Promise<void>;
  listAuditLogs(limit?: number): Promise<AdminAuditEntry[]>;
}
