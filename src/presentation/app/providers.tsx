import type { ReactNode } from 'react';
import { PlanProvider } from '@presentation/state/PlanStore';
import { ThemeProvider } from '@presentation/state/ThemeStore';
import { RoomProvider } from '@presentation/state/RoomStore';
import { NavProvider } from '@presentation/state/NavStore';
import { UiProvider } from '@presentation/state/UiStore';
import { AccountProvider, type AccountContextValue } from '@presentation/state/AccountStore';
import { PushProvider } from '@presentation/state/PushStore';
import { PwaInstallProvider } from '@presentation/state/PwaInstallStore';
import { ToastProvider } from '@presentation/components/ui/Toast';
import { SyncCoordinator } from '@presentation/components/SyncCoordinator';
import { RoomNotices } from '@presentation/components/RoomNotices';

/** Composition root for the app-wide context providers. */
export function Providers({
  children,
  accountOverride,
}: {
  children: ReactNode;
  accountOverride?: Partial<AccountContextValue>;
}) {
  return (
    // Theme is outermost and depends on nothing else: it's device-local, so it
    // deliberately sits outside the plan (and therefore outside sync).
    <ThemeProvider>
      <RoomProvider>
        <PlanProvider>
          <AccountProvider override={accountOverride}>
            <SyncCoordinator />
            <NavProvider>
              <UiProvider>
                <ToastProvider>
                  <PwaInstallProvider>
                    <PushProvider>
                      <RoomNotices />
                      {children}
                    </PushProvider>
                  </PwaInstallProvider>
                </ToastProvider>
              </UiProvider>
            </NavProvider>
          </AccountProvider>
        </PlanProvider>
      </RoomProvider>
    </ThemeProvider>
  );
}
