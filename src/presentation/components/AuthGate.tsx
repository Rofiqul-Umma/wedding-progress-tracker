import type { ReactNode } from 'react';
import { useAccount } from '@presentation/state/AccountStore';
import { AuthPage } from '@presentation/pages/AuthPage';
import { AccountStatusPage } from '@presentation/components/AccountStatusPage';

/**
 * Enforces mandatory Email/Password authentication and admin approval before
 * rendering the planner shell. When Firebase is not configured (local offline
 * dev mode and existing unit tests), renders children directly.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const account = useAccount();

  if (!account.enabled) {
    return <>{children}</>;
  }

  if (account.status === 'loading') {
    return <AccountStatusPage status="loading" />;
  }

  if (
    account.status === 'pendingApproval' ||
    account.status === 'rejected' ||
    account.status === 'disabled'
  ) {
    return <AccountStatusPage status={account.status} />;
  }

  if (account.status === 'signedOut' || account.status === 'signingIn') {
    return <AuthPage />;
  }

  if (account.status === 'error' && !account.user) {
    return <AuthPage />;
  }

  if (account.status === 'error') {
    return <AccountStatusPage status="error" />;
  }

  if (!account.user || account.user.status !== 'active') {
    return <AuthPage />;
  }

  return <>{children}</>;
}
