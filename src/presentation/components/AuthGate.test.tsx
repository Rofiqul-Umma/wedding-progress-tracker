import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { AuthGate } from './AuthGate';

describe('AuthGate & AuthPage', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('bypasses auth gate when Firebase is not configured (offline local dev)', () => {
    renderWithProviders(
      <AuthGate>
        <div>Planner Content</div>
      </AuthGate>,
      { accountOverride: { enabled: false, status: 'signedOut' } },
    );

    expect(screen.getByText('Planner Content')).toBeInTheDocument();
  });

  it('renders Sign In & Create Account forms with autofill attributes and room invite banner when signed out', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/?room=abc123');
    const signIn = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(
      <AuthGate>
        <div>Planner Content</div>
      </AuthGate>,
      {
        accountOverride: {
          enabled: true,
          status: 'signedOut',
          user: null,
          signIn,
        },
      },
    );

    expect(screen.queryByText('Planner Content')).not.toBeInTheDocument();
    expect(
      screen.getByText(/sign in with an approved account to open this shared wedding plan/i),
    ).toBeInTheDocument();

    const emailInput = screen.getByLabelText(/email address/i);
    const pwInput = screen.getByLabelText(/^password$/i);
    expect(emailInput).toHaveAttribute('autocomplete', 'username');
    expect(pwInput).toHaveAttribute('autocomplete', 'current-password');

    // Toggle password visibility
    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    await user.click(toggleBtn);
    expect(pwInput).toHaveAttribute('type', 'text');

    await user.type(emailInput, 'bride@example.com');
    await user.type(pwInput, 'secret-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(signIn).toHaveBeenCalledWith('bride@example.com', 'secret-password', expect.any(Object));

    // Switch to Create Account tab
    await user.click(screen.getByRole('tab', { name: /create account/i }));
    const regName = screen.getByLabelText(/full name/i);
    const regPw = screen.getByLabelText(/^password$/i);
    expect(regName).toHaveAttribute('autocomplete', 'name');
    expect(regPw).toHaveAttribute('autocomplete', 'new-password');
  });

  it('blocks planner content and shows pending approval screen', () => {
    renderWithProviders(
      <AuthGate>
        <div>Planner Content</div>
      </AuthGate>,
      { accountOverride: { enabled: true, status: 'pendingApproval', user: null } },
    );
    expect(screen.queryByText('Planner Content')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /account pending approval/i })).toBeInTheDocument();
  });

  it('blocks planner content and shows rejected registration screen', () => {
    renderWithProviders(
      <AuthGate>
        <div>Planner Content</div>
      </AuthGate>,
      { accountOverride: { enabled: true, status: 'rejected', user: null } },
    );
    expect(screen.queryByText('Planner Content')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /registration declined/i })).toBeInTheDocument();
  });

  it('renders disabled account screen', () => {
    renderWithProviders(
      <AuthGate>
        <div>Planner Content</div>
      </AuthGate>,
      { accountOverride: { enabled: true, status: 'disabled', user: null } },
    );
    expect(screen.queryByText('Planner Content')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /account suspended/i })).toBeInTheDocument();
  });

  it('renders planner content for active authenticated users', () => {
    renderWithProviders(
      <AuthGate>
        <div>Planner Content</div>
      </AuthGate>,
      {
        accountOverride: {
          enabled: true,
          status: 'connected',
          user: {
            uid: 'u1',
            displayName: 'Amara',
            email: 'amara@example.com',
            photoURL: '',
            role: 'user',
            status: 'active',
          },
        },
      },
    );
    expect(screen.getByText('Planner Content')).toBeInTheDocument();
  });
});
