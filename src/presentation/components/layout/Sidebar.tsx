import { useTranslation } from 'react-i18next';
import { PAGES } from './pages';
import { Icon } from '@presentation/components/ui/Icon';
import { BrandLockup } from '@presentation/components/ui/BrandLockup';
import { CartoonAvatar } from '@presentation/components/ui/CartoonAvatar';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav, type PageId } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useAccount } from '@presentation/state/AccountStore';
import { openTasks, sesOpen } from '@domain/services/progress';
import { cn } from '@presentation/lib/cn';

export function useNavCounts(): Record<PageId, number> {
  const { state } = usePlan();
  const account = useAccount();
  return {
    dashboard: 0,
    vendors: state.vendors.length,
    budget: state.budget.length,
    tasks: openTasks(state.tasks),
    shopping: state.shopping.filter((i) => i.status !== 'purchased').length,
    seserahan: sesOpen(state.seserahan),
    contacts: state.contacts.length,
    guests: (state.guests ?? []).length,
    reports: 0,
    users: account.user?.role === 'admin' ? account.pendingUsersCount : 0,
    settings: 0,
  };
}

/**
 * Navigation content shared by the desktop rail and the mobile drawer.
 * `onNavigate` lets the drawer close itself after a selection.
 */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { page, go } = useNav();
  const { openShare } = useUi();
  const account = useAccount();
  const counts = useNavCounts();
  const isAdmin = account.user?.role === 'admin';
  const visiblePages = PAGES.filter((p) => !p.adminOnly || isAdmin);
  const { p1, p2, avatar1, avatar2 } = state.wedding;
  const userName = `${p1 || t('user.partnerFallback')} & ${p2 || ''}`.replace(
    / & $/,
    '',
  );

  const navTo = (id: PageId) => {
    go(id);
    onNavigate?.();
  };
  const toShare = () => {
    openShare();
    onNavigate?.();
  };
  const toSettings = () => {
    go('settings');
    onNavigate?.();
  };

  return (
    <div className="flex min-h-full flex-col px-[18px] pb-5 pt-[26px]">
      <div className="flex px-2 pb-[26px]">
        <BrandLockup />
      </div>
      <nav className="flex flex-col gap-[3px]">
        {visiblePages.map((p) => {
          const active = p.id === page;
          const count = counts[p.id];
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => navTo(p.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3.5 py-[11px] text-left text-sm font-semibold transition-colors duration-150 ease-planner',
                active
                  ? p.id === 'dashboard'
                    ? 'bg-lime-soft font-bold text-lime-ink'
                    : 'bg-lime font-bold text-on-lime shadow-sm'
                  : 'text-muted hover:bg-panel hover:text-ink',
              )}
            >
              <Icon name={p.icon} />
              <span className="flex-1">{t(`nav.${p.id}`)}</span>
              {count > 0 && (
                <span
                  className={cn(
                    'rounded-full px-2 py-px text-[11px] font-bold',
                    // On the lime active pill, which doesn't change with theme.
                    active ? 'bg-black/10 text-on-lime' : 'bg-panel text-muted',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-1 pt-4">
        <div className="flex items-center gap-[11px] rounded-xl p-2">
          <button
            type="button"
            onClick={toSettings}
            title={t('user.settingsTitle')}
            aria-label={t('user.settingsTitle')}
            className="flex flex-none items-center"
          >
            <CartoonAvatar value={avatar1} letter={(p1 || 'A')[0]} size={34} />
            {/* A single-name plan keeps exactly today's single circle. */}
            {(p2 || avatar2) && (
              <CartoonAvatar
                value={avatar2}
                letter={(p2 || 'B')[0]}
                size={34}
                className="-ml-2.5 ring-2 ring-app"
              />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-bold">{userName}</div>
            <div className="text-[11.5px] text-faint">{t('user.role')}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={toShare}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-[11px] text-left text-sm font-semibold text-muted transition-colors hover:bg-panel hover:text-ink"
        >
          <Icon name="share" />
          <span className="flex-1">{t('room.share')}</span>
        </button>
        <button
          type="button"
          onClick={toSettings}
          aria-current={page === 'settings' ? 'page' : undefined}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl px-3.5 py-[11px] text-left text-sm font-semibold transition-colors duration-150 ease-planner',
            page === 'settings'
              ? 'bg-lime font-bold text-on-lime shadow-sm'
              : 'text-muted hover:bg-panel hover:text-ink',
          )}
        >
          <Icon name="settings" />
          <span className="flex-1">{t('common.settings')}</span>
        </button>
      </div>
    </div>
  );
}

/** Fixed navigation rail shown on wide viewports. */
export function Sidebar() {
  return (
    <aside className="w-[232px] flex-none overflow-y-auto border-r border-line pl-[var(--sa-left)] pt-[var(--sa-top)] pb-[var(--sa-bottom)] max-[860px]:hidden print:hidden">
      <SidebarContent />
    </aside>
  );
}
