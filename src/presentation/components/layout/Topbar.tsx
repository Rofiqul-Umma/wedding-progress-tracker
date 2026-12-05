import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { Button } from '@presentation/components/ui/Button';
import { IconButton } from '@presentation/components/ui/IconButton';
import { NotificationsPanel } from '@presentation/components/NotificationsPanel';
import { RoomPresence } from '@presentation/components/RoomPresence';
import { usePlan } from '@presentation/state/PlanStore';
import { useRoom } from '@presentation/state/RoomStore';
import { useNav } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useFormat } from '@presentation/hooks/useFormat';
import { useOpenAdd } from '@presentation/hooks/useOpenAdd';
import {
  openTasks,
  sesDone,
  shopBought,
  attendingPax,
  guestsAttendingCount,
  guestsDeclinedCount,
  guestsMonetaryTotal,
} from '@domain/services/progress';
import { vendorsTotal } from '@domain/services/budget';

function greetingKey(): 'morning' | 'afternoon' | 'evening' {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
}

export function Topbar() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { enabled, status } = useRoom();
  const { page, search, setSearch } = useNav();
  const { openNav, openShare } = useUi();
  const { money } = useFormat();
  const openAdd = useOpenAdd();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth <= 460) {
          setMobileSearchOpen(true);
        } else {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const inRoom = enabled && status === 'connected';

  let title: string;
  let sub: string;
  let addLabel: string;

  switch (page) {
    case 'vendors':
      title = t('topbar.vendorsTitle');
      sub = t('topbar.vendorsSub', {
        count: state.vendors.length,
        committed: money(vendorsTotal(state.vendors)),
      });
      addLabel = t('topbar.addVendor');
      break;
    case 'budget':
      title = t('topbar.budgetTitle');
      sub = t('topbar.budgetSub');
      addLabel = t('topbar.addExpense');
      break;
    case 'tasks':
      title = t('topbar.tasksTitle');
      sub = t('topbar.tasksSub', {
        open: openTasks(state.tasks),
        total: state.tasks.length,
      });
      addLabel = t('topbar.addTask');
      break;
    case 'shopping':
      title = t('topbar.shoppingTitle');
      sub = t('topbar.shoppingSub', {
        bought: shopBought(state.shopping),
        total: state.shopping.length,
      });
      addLabel = t('topbar.addShopping');
      break;
    case 'seserahan':
      title = t('topbar.seserahanTitle');
      sub = t('topbar.seserahanSub', {
        done: sesDone(state.seserahan),
        total: state.seserahan.length,
      });
      addLabel = t('topbar.addItem');
      break;
    case 'contacts':
      title = t('topbar.contactsTitle');
      sub = t('topbar.contactsSub', { count: state.contacts.length });
      addLabel = t('topbar.addContact');
      break;
    case 'guests': {
      const guests = state.guests ?? [];
      const received = guestsMonetaryTotal(guests);
      title = t('topbar.guestsTitle');
      sub =
        t('topbar.guestsSub', {
          attending: guestsAttendingCount(guests),
          pax: attendingPax(guests),
          declined: guestsDeclinedCount(guests),
        }) +
        (received > 0
          ? ` · ${t('topbar.guestsReceived', {
              amount: money(received, Number.isInteger(received) ? 0 : 2),
            })}`
          : '');
      addLabel = t('topbar.addGuest');
      break;
    }
    case 'notes': {
      const notes = state.notes ?? [];
      const pinned = notes.filter((n) => n.pinned).length;
      title = t('topbar.notesTitle');
      sub = t('topbar.notesSub', { count: notes.length, pinned });
      addLabel = t('topbar.addNote');
      break;
    }
    case 'reports':
      title = t('topbar.reportsTitle');
      sub = t('topbar.reportsSub');
      addLabel = '';
      break;
    case 'users':
      title = t('topbar.usersTitle');
      sub = t('topbar.usersSub');
      addLabel = '';
      break;
    case 'settings':
      title = t('topbar.settingsTitle');
      sub = t('topbar.settingsSub');
      addLabel = '';
      break;
    case 'dashboard':
    default:
      title = t('topbar.dashboardTitle');
      sub = t('topbar.dashboardSub', {
        greeting: t(`greeting.${greetingKey()}`),
        p1: state.wedding.p1,
        p2: state.wedding.p2,
      });
      addLabel = t('topbar.addTask');
      break;
  }

  const activeSearch = search.trim() !== '';

  if (mobileSearchOpen) {
    return (
      <header className="flex flex-none items-center gap-2 border-b border-line px-4 py-3 pl-[calc(1rem+var(--sa-left))] pr-[calc(1rem+var(--sa-right))] pt-[calc(1rem+var(--sa-top))] max-[420px]:gap-1.5 max-[420px]:px-3 max-[420px]:pl-[calc(0.75rem+var(--sa-left))] max-[420px]:pr-[calc(0.75rem+var(--sa-right))] print:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-ink bg-panel px-3 py-2">
          <Icon name="search" size={19} className="text-faint" />
          <input
            type="search"
            autoFocus
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            aria-label={t('common.searchAria')}
            className="w-full border-0 bg-transparent text-[16px] outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-muted hover:text-ink"
              aria-label={t('forms.common.remove')}
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setMobileSearchOpen(false);
          }}
        >
          {t('common.cancel')}
        </Button>
      </header>
    );
  }

  return (
    <header className="flex flex-none items-center gap-4 border-b border-line px-[26px] py-[22px] pl-[calc(1.625rem+var(--sa-left))] pr-[calc(1.625rem+var(--sa-right))] pt-[calc(1.375rem+var(--sa-top))] max-[860px]:gap-2.5 max-[860px]:p-4 max-[860px]:pl-[calc(1rem+var(--sa-left))] max-[860px]:pr-[calc(1rem+var(--sa-right))] max-[860px]:pt-[calc(1rem+var(--sa-top))] max-[420px]:gap-1.5 max-[420px]:py-3 max-[420px]:pl-[calc(0.75rem+var(--sa-left))] max-[420px]:pr-[calc(0.75rem+var(--sa-right))] max-[420px]:pt-[calc(0.75rem+var(--sa-top))] print:hidden">
      <IconButton
        icon="menu"
        label={t('nav.menu')}
        onClick={openNav}
        className="hidden h-10 w-10 max-[860px]:grid max-[460px]:h-9 max-[460px]:w-9"
      />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold tracking-tight max-[520px]:text-xl max-[380px]:text-[17px]">
          {title}
        </h1>
        <p className="mt-[3px] truncate text-[13px] text-muted max-[460px]:hidden">
          {sub}
        </p>
      </div>
      <div className="ml-auto flex min-w-0 flex-none items-center gap-2.5 max-[560px]:gap-1.5 max-[420px]:gap-1">
        <label className="flex w-[140px] items-center gap-2 rounded-xl border border-transparent bg-panel px-[13px] py-[9px] transition-colors focus-within:border-ink focus-within:bg-app lg:w-[210px] max-[960px]:hidden">
          <Icon name="search" size={19} className="text-faint" />
          <input
            ref={searchInputRef}
            type="search"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            aria-label={t('common.searchAria')}
            className="w-full min-w-0 border-0 bg-transparent text-[16px] sm:text-[13.5px] outline-none"
          />
          <kbd className="hidden select-none rounded bg-app px-1.5 py-0.5 text-[10px] font-semibold text-faint border border-line lg:inline-block">
            ⌘K
          </kbd>
        </label>
        <div className="relative hidden max-[960px]:block">
          <IconButton
            icon="search"
            label={t('common.search')}
            onClick={() => setMobileSearchOpen(true)}
          />
          {activeSearch && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-app bg-lime-ink"
            />
          )}
        </div>
        {inRoom && (
          <div className="max-[620px]:hidden">
            <RoomPresence />
          </div>
        )}
        {enabled && (
          <>
            <Button
              variant={inRoom ? 'ghost' : 'default'}
              icon="share"
              onClick={openShare}
              className="max-[1020px]:hidden"
            >
              {t('room.share')}
            </Button>
            <IconButton
              icon="share"
              label={t('room.share')}
              onClick={openShare}
              className="hidden max-[1020px]:grid"
            />
          </>
        )}
        <NotificationsPanel />
        {page !== 'reports' && page !== 'users' && page !== 'settings' && (
          <Button
            variant="primary"
            icon="add"
            onClick={openAdd}
            aria-label={addLabel}
            className="max-[1020px]:h-9 max-[1020px]:w-9 max-[1020px]:px-0 max-[1020px]:py-0"
          >
            <span className="max-[1020px]:hidden">{addLabel}</span>
          </Button>
        )}
      </div>
    </header>
  );
}
