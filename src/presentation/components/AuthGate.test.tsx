import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { AuthGate } from './AuthGate';

function mockMotionPreference(allowsMotion: boolean) {
  const query = '(prefers-reduced-motion: no-preference)';
  const matchMedia = window.matchMedia;
  const events = new EventTarget();
  const media = {
    ...matchMedia(query),
    matches: allowsMotion,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
  };
  vi.spyOn(window, 'matchMedia').mockImplementation((value) =>
    value === query ? media : matchMedia(value),
  );
  return events;
}

describe('AuthGate & AuthPage', () => {
  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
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

  it('keeps the sign-in panel before the story and artwork in reading order', () => {
    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut' },
    });

    const headline = screen.getByText('Plan your wedding together.').closest('p');
    const illustration = headline?.nextElementSibling;
    expect(headline).toBeVisible();
    expect(headline?.parentElement?.previousElementSibling).toContainElement(
      screen.getByRole('heading', { name: 'Welcome back' }),
    );
    expect(illustration).toHaveAttribute('aria-hidden', 'true');
    expect(illustration?.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('uses the still illustration when reduced motion is preferred', () => {
    mockMotionPreference(false);
    const { container } = renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut' },
    });

    expect(container.querySelector('.auth-illustration img')).toBeVisible();
    expect(container.querySelector('.auth-illustration video')).toBeNull();
  });

  it.each(['ended', 'error'] as const)('returns to the still illustration on video %s', (event) => {
    mockMotionPreference(true);
    const { container } = renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut' },
    });

    const video = container.querySelector<HTMLVideoElement>('.auth-illustration video')!;
    const frame = video.parentElement;
    expect(video).toHaveAttribute('autoplay');
    expect(video).toHaveAttribute('playsinline');
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(false);
    expect(frame).not.toHaveAttribute('data-playing');

    fireEvent.playing(video);
    expect(frame).toHaveAttribute('data-playing', 'true');
    fireEvent[event](video);
    expect(video).not.toBeInTheDocument();
    expect(frame).not.toHaveAttribute('data-playing');
    expect(frame?.querySelector('img')).toBeVisible();
  });

  it('stops the illustration when the device switches to reduced motion', () => {
    const media = mockMotionPreference(true);
    const { container } = renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut' },
    });

    const video = container.querySelector('.auth-illustration video')!;
    fireEvent.playing(video);
    act(() => { media.dispatchEvent(Object.assign(new Event('change'), { matches: false })); });

    expect(video).not.toBeInTheDocument();
    expect(container.querySelector('.auth-illustration img')).toBeVisible();
  });

  it('switches the sign-in copy to Indonesian without resetting the form', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut' },
    });

    await user.type(screen.getByLabelText('Email address'), 'amara@example.com');
    await user.click(screen.getByRole('button', { name: 'Language' }));

    const heading = await screen.findByRole('heading', { name: 'Selamat datang' });
    expect(heading).toBeVisible();
    expect(heading).toHaveAttribute('data-alternate-copy', 'Welcome back');
    expect(screen.getByText('Rencanakan nikah bersama.')).toBeVisible();
    expect(screen.getByLabelText('Alamat email')).toHaveValue('amara@example.com');
  });

  it('switches the sign-in theme from the header without resetting the form', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut' },
    });

    const email = screen.getByLabelText('Email address');
    await user.type(email, 'amara@example.com');
    const themeToggle = screen.getByRole('button', { name: 'Appearance' });

    await user.click(themeToggle);
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(email).toHaveValue('amara@example.com');

    await user.click(themeToggle);
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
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
    expect(screen.getByRole('banner')).toHaveTextContent('Evermore');
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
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

    const signInTab = screen.getByRole('tab', { name: 'Sign in' });
    signInTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Create account' })).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: 'Request an account' })).toBeVisible();
    const regName = screen.getByLabelText(/full name/i);
    const regPw = screen.getByLabelText(/^password$/i);
    expect(regName).toHaveAttribute('autocomplete', 'name');
    expect(regPw).toHaveAttribute('autocomplete', 'new-password');
  });

  it('shows registration confirmation and carries the email back to sign in', async () => {
    const user = userEvent.setup();
    const register = vi.fn().mockResolvedValue({ status: 'pending' });

    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut', register },
    });

    await user.click(screen.getByRole('tab', { name: 'Create account' }));
    await user.type(screen.getByLabelText('Full name'), 'Amara');
    await user.type(screen.getByLabelText('Email address'), 'amara@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(register).toHaveBeenCalledWith('Amara', 'amara@example.com', 'secret-password');
    expect(await screen.findByRole('heading', { level: 1, name: 'Registration submitted' })).toBeVisible();
    expect(screen.getByText(/amara@example.com.*administrator approval/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
    expect(screen.getByLabelText('Email address')).toHaveValue('amara@example.com');
  });

  it('carries the sign-in email to password reset and shows the result', async () => {
    const user = userEvent.setup();
    const sendPasswordReset = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut', sendPasswordReset },
    });

    await user.type(screen.getByLabelText('Email address'), 'amara@example.com');
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Reset your password' })).toBeVisible();
    expect(screen.getByLabelText('Email address')).toHaveValue('amara@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(sendPasswordReset).toHaveBeenCalledWith('amara@example.com');
    expect(await screen.findByText(/a password reset link has been sent/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
  });

  it('shows Evermore branding while checking the session', () => {
    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'loading' },
    });

    expect(screen.getByText('Evermore')).toBeVisible();
    expect(screen.getByText(/checking your evermore session/i)).toBeVisible();
    expect(screen.queryByText('Planner Content')).not.toBeInTheDocument();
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

  it('applies user-invalid-fallback immediately on invalid submit and clears without a 1-keystroke lag when fixed', async () => {
    const user = userEvent.setup();
    const signIn = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(<AuthGate>Planner Content</AuthGate>, {
      accountOverride: { enabled: true, status: 'signedOut', signIn },
    });

    const emailInput = screen.getByLabelText('Email address');
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');
    expect(emailInput).not.toHaveClass('user-invalid-fallback');

    // Submit while empty -> invalid styling applies immediately, signIn is not called
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(signIn).not.toHaveBeenCalled();
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput).toHaveClass('user-invalid-fallback');

    // Type a valid email -> error clears cleanly on that final keystroke without lagging
    await user.type(emailInput, 'amara@example.com');
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');
    expect(emailInput).not.toHaveClass('user-invalid-fallback');
    expect(emailInput).toHaveClass('user-valid-fallback');
  });
});
