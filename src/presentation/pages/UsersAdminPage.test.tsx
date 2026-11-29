import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { Sidebar } from '@presentation/components/layout/Sidebar';
import { UsersAdminPage } from './UsersAdminPage';
import type {
  CreateManagedUserInput,
  UpdateManagedUserPatch,
  UserManagementRepository,
} from '@domain/repositories/UserManagementRepository';
import type { AdminAuditEntry, ManagedUser } from '@domain/entities/user';

const adminUser = {
  uid: 'admin-1',
  displayName: 'Amara Admin',
  email: 'admin@evermore.app',
  photoURL: '',
  role: 'admin' as const,
  status: 'active' as const,
};

const regularUser = {
  uid: 'user-2',
  displayName: 'Julian User',
  email: 'julian@evermore.app',
  photoURL: '',
  role: 'user' as const,
  status: 'active' as const,
};

const sampleDirectory: ManagedUser[] = [
  {
    uid: 'admin-1',
    email: 'admin@evermore.app',
    displayName: 'Amara Admin',
    role: 'admin',
    status: 'active',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
  {
    uid: 'user-pending',
    email: 'guest.partner@evermore.app',
    displayName: 'New Partner',
    role: 'user',
    status: 'pending',
    createdAt: '2026-10-05T00:00:00.000Z',
    updatedAt: '2026-10-05T00:00:00.000Z',
  },
];

function makeFakeRepo(initialUsers: ManagedUser[] = sampleDirectory): UserManagementRepository {
  const users = [...initialUsers];
  return {
    listUsers: vi.fn(async () => ({
      users: [...users],
      summary: {
        total: users.length,
        pending: users.filter((u) => u.status === 'pending').length,
        active: users.filter((u) => u.status === 'active').length,
        disabled: users.filter((u) => u.status === 'disabled').length,
        rejected: users.filter((u) => u.status === 'rejected').length,
        admins: users.filter((u) => u.role === 'admin').length,
      },
    })),
    createUser: vi.fn(async (input: CreateManagedUserInput): Promise<ManagedUser> => ({
      uid: 'created-1',
      email: input.email,
      displayName: input.displayName,
      role: input.role,
      status: 'active',
      createdAt: '2026-10-10T00:00:00.000Z',
      updatedAt: '2026-10-10T00:00:00.000Z',
    })),
    updateUser: vi.fn(async (uid: string, patch: UpdateManagedUserPatch): Promise<ManagedUser> => {
      const idx = users.findIndex((u) => u.uid === uid);
      users[idx] = { ...users[idx], ...patch };
      return users[idx];
    }),
    deleteUser: vi.fn(async () => undefined),
    sendPasswordReset: vi.fn(async () => undefined),
    listAuditLogs: vi.fn(async (): Promise<AdminAuditEntry[]> => [
      {
        id: 'log-1',
        actorUid: 'admin-1',
        actorEmail: 'admin@evermore.app',
        targetUid: 'user-pending',
        targetEmail: 'guest.partner@evermore.app',
        action: 'user_approved',
        before: { status: 'pending' },
        after: { status: 'active' },
        createdAt: '2026-10-06T00:00:00.000Z',
      },
    ]),
  };
}

describe('Role-gated Admin User Management', () => {
  it('hides Users nav item for standard users and shows it with pending badge for admins', () => {
    renderWithProviders(<Sidebar />, {
      accountOverride: { enabled: true, status: 'connected', user: regularUser, pendingUsersCount: 3 },
    });
    expect(screen.queryByRole('button', { name: /users/i })).not.toBeInTheDocument();

    renderWithProviders(<Sidebar />, {
      accountOverride: { enabled: true, status: 'connected', user: adminUser, pendingUsersCount: 3 },
    });
    const usersBtn = screen.getByRole('button', { name: /users/i });
    expect(usersBtn).toBeInTheDocument();
    expect(usersBtn).toHaveTextContent('3');
  });

  it('loads directory, approves pending users, enforces self guards, and displays audit logs', async () => {
    const user = userEvent.setup();
    const repo = makeFakeRepo();

    renderWithProviders(<UsersAdminPage repo={repo} />, {
      accountOverride: { enabled: true, status: 'connected', user: adminUser },
    });

    await waitFor(() => {
      expect(screen.getByText('New Partner')).toBeInTheDocument();
    });

    const roleFilter = screen.getByRole('combobox', { name: /account role/i });
    expect(roleFilter).toHaveClass('appearance-none', 'pr-10');

    // Self-delete button on own row is disabled and secondary actions keep accessible labels
    const selfDeleteBtn = screen.getByRole('button', { name: /delete admin@evermore\.app/i });
    expect(selfDeleteBtn).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /reset password admin@evermore\.app/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /suspend admin@evermore\.app/i })).toBeDisabled();

    // Verify merged identity column and responsive data-col markers exist (no duplicate email column)
    expect(screen.queryByRole('columnheader', { name: /^email$/i })).not.toBeInTheDocument();
    expect(document.querySelector('td[data-col="role"]')).toBeInTheDocument();
    expect(document.querySelector('td[data-col="status"]')).toBeInTheDocument();
    expect(document.querySelector('td[data-col="created"]')).toBeInTheDocument();
    expect(document.querySelector('td[data-col="lastLogin"]')).toBeInTheDocument();
    expect(document.querySelector('td[data-col="actions"]')).toBeInTheDocument();

    // Approve pending user
    await user.click(screen.getByRole('button', { name: /^approve$/i }));
    await waitFor(() => {
      expect(repo.updateUser).toHaveBeenCalledWith('user-pending', { status: 'active' });
    });

    // Switch to Audit Log tab
    await user.click(screen.getByRole('tab', { name: /audit log/i }));
    await waitFor(() => {
      expect(screen.getByText('guest.partner@evermore.app')).toBeInTheDocument();
    });
  });

  it('creates an active user via UserFormModal outside inert #app-shell', async () => {
    const user = userEvent.setup();
    const repo = makeFakeRepo();

    renderWithProviders(
      <div id="app-shell">
        <UsersAdminPage repo={repo} />
      </div>,
      {
        accountOverride: { enabled: true, status: 'connected', user: adminUser },
      },
    );

    await waitFor(() => {
      expect(screen.getByText('New Partner')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /add user/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.closest('[inert]')).toBeNull();
    expect(document.getElementById('app-shell')).toHaveAttribute('inert');
    const modalRole = screen.getByLabelText(/account role/i, { selector: '#admin-create-role' });
    expect(modalRole).toHaveClass('appearance-none', 'pr-10');
    await user.type(screen.getByLabelText(/full name/i), 'Wedding Planner');
    await user.type(screen.getByLabelText(/email address/i), 'planner@evermore.app');
    await user.type(screen.getByLabelText(/initial password/i), 'planner-pass-1');
    await user.click(screen.getByRole('button', { name: /create user/i }));

    await waitFor(() => {
      expect(repo.createUser).toHaveBeenCalledWith({
        displayName: 'Wedding Planner',
        email: 'planner@evermore.app',
        role: 'user',
        sendResetEmail: false,
        password: 'planner-pass-1',
      });
    });
  });
});
