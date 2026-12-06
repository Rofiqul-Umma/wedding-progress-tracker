import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { ProgressBar } from '@presentation/components/ui/ProgressBar';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav } from '@presentation/state/NavStore';
import { useFormat } from '@presentation/hooks/useFormat';
import { daysUntil } from '@domain/services/schedule';
import {
  totalSpent,
  totalBudget,
  budgetUsedPct,
} from '@domain/services/budget';
import {
  tasksDone,
  openTasks,
  taskPct,
  sesDone,
  sesPct,
  shopBought,
  shopPct,
  attendingPax,
  guestsAttendingCount,
  guestsInvitedPct,
  guestsMonetaryTotal,
  guestsWithGiftsCount,
} from '@domain/services/progress';
import { cn } from '@presentation/lib/cn';
import countdownCalendar from './assets/countdown-calendar.webp';
import goalTimelineCouple from './assets/goal-timeline-couple.webp';
import budgetIllustration from './assets/overview-budget.webp';
import guestsIllustration from './assets/overview-guests.webp';
import seserahanIllustration from './assets/overview-seserahan.webp';
import shoppingIllustration from './assets/overview-shopping.webp';

interface CardProps {
  hero?: boolean;
  icon: string;
  label: string;
  value: string;
  bar?: { value: number; color: string };
  sub: string;
  backdropArt?: string;
  onClick?: () => void;
}

function OverviewCard({ hero, icon, label, value, bar, sub, backdropArt, onClick }: CardProps) {
  const hasBackdrop = Boolean(backdropArt);
  const classes = cn(
    'flex min-w-0 flex-col gap-[9px] rounded-card border p-4 text-left shadow-sm',
    hero ? 'relative border-lime bg-lime [container-type:inline-size]' : 'border-line bg-app',
    hasBackdrop && 'relative overflow-hidden',
    onClick && 'transition-transform hover:-translate-y-px hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink',
    'max-[560px]:gap-1.5 max-[560px]:p-3',
    hero ? 'max-[560px]:col-span-2' : 'max-[560px]:last:col-span-2',
  );
  const content = (
    <>
      <div className={cn('flex items-center gap-[9px] max-[560px]:gap-2', hasBackdrop && 'relative z-10')}>
        <span
          className={cn(
            'grid h-[30px] w-[30px] place-items-center rounded-[9px] max-[560px]:h-6 max-[560px]:w-6 max-[560px]:rounded-lg',
            hero ? 'bg-black/10 text-on-lime' : 'bg-panel text-ink',
          )}
        >
          <Icon
            name={icon}
            size={18}
            className="max-[560px]:h-[15px] max-[560px]:w-[15px]"
          />
        </span>
        <span
          className={cn(
            'text-[12.5px] font-bold max-[560px]:text-[11.5px]',
            hero ? 'text-on-lime' : 'text-muted',
          )}
        >
          {label}
        </span>
      </div>
      <div
        className={cn(
          'font-extrabold leading-[1.1] tracking-tight tnum',
          hero
            ? 'relative z-10 whitespace-nowrap text-[clamp(1.25rem,15.5cqi,1.625rem)] text-on-lime'
            : cn('break-words text-[26px] max-[560px]:text-[21px] max-[360px]:text-[17px]', hasBackdrop && 'relative z-10'),
        )}
      >
        {value}
      </div>
      {bar && (
        <div className={cn(hasBackdrop && 'relative z-10')}>
          <ProgressBar value={bar.value} color={bar.color} height={7} />
        </div>
      )}
      <div
        className={cn(
          'mt-auto text-xs font-semibold max-[560px]:text-[11px] max-[560px]:leading-snug',
          hero
            ? 'relative z-10 max-w-[calc(100%-4.75rem)] text-on-lime'
            : cn('text-faint', hasBackdrop && 'relative z-10'),
        )}
      >
        {sub}
      </div>
      {hero && (
        <img
          src={countdownCalendar}
          alt=""
          width={400}
          height={400}
          className="pointer-events-none absolute bottom-3 right-3 h-[calc(100%-3.5rem)] max-h-[75px] w-[36%] max-w-[75px] rotate-[4deg] object-contain object-right-bottom max-[560px]:bottom-2 max-[560px]:right-4 max-[560px]:h-[calc(100%-1.5rem)]"
        />
      )}
      {backdropArt && (
        <img
          src={backdropArt}
          alt=""
          width={768}
          height={768}
          loading="lazy"
          className="overview-card-watermark pointer-events-none absolute -bottom-2 -right-1.5 z-0 h-[116px] w-[116px] object-contain object-right-bottom max-[560px]:-bottom-1.5 max-[560px]:-right-1 max-[560px]:h-[92px] max-[560px]:w-[92px]"
        />
      )}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {content}
      </button>
    );
  }
  return <div className={classes}>{content}</div>;
}

export function OverviewCards() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { go } = useNav();
  const { money, date } = useFormat();
  const { wedding, budget, vendors, tasks, seserahan, shopping } = state;
  const guests = state.guests ?? [];

  const dleft = daysUntil(wedding.date);
  const sp = totalSpent(budget, vendors, shopping, seserahan);
  const tb = totalBudget(wedding);
  const rem = tb - sp;
  const budPct = budgetUsedPct(wedding, budget, vendors, shopping, seserahan);

  const countdown =
    dleft === null
      ? t('overview.setDate')
      : dleft > 0
        ? t('overview.days', { count: dleft })
        : dleft === 0
          ? t('overview.today')
          : t('overview.married');

  const budgetSub =
    t('overview.budgetSub', { spent: money(sp), total: money(tb) }) +
    (rem < 0 ? ` · ${t('overview.over', { amount: money(-rem) })}` : '');

  const sT = seserahan.length;
  const shopT = shopping.length;
  const attCount = guestsAttendingCount(guests);
  const attPax = attendingPax(guests);
  const guestReceived = guestsMonetaryTotal(guests);
  const guestGifts = guestsWithGiftsCount(guests);
  const guestsSub =
    guests.length === 0
      ? t('overview.noGuests')
      : guestReceived > 0
        ? t('overview.guestsSubReceived', {
            pax: attPax,
            received: money(guestReceived, Number.isInteger(guestReceived) ? 0 : 2),
          })
        : guestGifts > 0
          ? t('overview.guestsSubGifts', { pax: attPax, count: guestGifts })
          : t('overview.guestsSub', { pax: attPax });

  const cards: (ReactNode | null)[] = [
    <OverviewCard
      key="countdown"
      hero
      icon="favorite"
      label={t('overview.countdown')}
      value={countdown}
      sub={wedding.date ? date(wedding.date) : t('overview.addDate')}
      onClick={() => go('settings')}
    />,
    <OverviewCard
      key="budget"
      icon="account_balance_wallet"
      label={t('overview.budgetUsed')}
      value={`${budPct}%`}
      bar={{ value: budPct, color: rem < 0 ? 'var(--color-bad)' : 'var(--color-lime-2)' }}
      sub={budgetSub}
      backdropArt={budgetIllustration}
    />,
    <OverviewCard
      key="tasks"
      icon="checklist"
      label={t('overview.tasksDone')}
      value={`${tasksDone(tasks)}/${tasks.length}`}
      bar={{ value: taskPct(tasks), color: 'var(--color-info)' }}
      sub={t('overview.stillOpen', { count: openTasks(tasks) })}
      backdropArt={goalTimelineCouple}
    />,
    <OverviewCard
      key="seserahan"
      icon="redeem"
      label={t('overview.seserahan')}
      value={`${sesDone(seserahan)}/${sT}`}
      bar={{ value: sesPct(seserahan), color: 'var(--color-warn)' }}
      sub={sT ? t('overview.prepared', { pct: sesPct(seserahan) }) : t('overview.noItems')}
      backdropArt={seserahanIllustration}
    />,
    <OverviewCard
      key="shopping"
      icon="shopping_bag"
      label={t('overview.shopping')}
      value={`${shopBought(shopping)}/${shopT}`}
      bar={{ value: shopPct(shopping), color: 'var(--color-lime-2)' }}
      sub={shopT ? t('overview.bought', { pct: shopPct(shopping) }) : t('overview.noItems')}
      backdropArt={shoppingIllustration}
    />,
    <OverviewCard
      key="guests"
      icon="groups"
      label={t('overview.guests')}
      value={`${attCount}/${guests.length}`}
      bar={{ value: guestsInvitedPct(guests), color: 'var(--color-info)' }}
      sub={guestsSub}
      backdropArt={guestsIllustration}
      onClick={() => go('guests')}
    />,
  ];

  return (
    // `auto-fit` can only fit one 178px column on a phone, which stacked all
    // five cards full-width and pushed the timeline off-screen. Below 560px the
    // four metric cards go two-across instead, with the hero spanning both.
    <div className="mb-[22px] grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3.5 max-[560px]:mb-4 max-[560px]:grid-cols-2 max-[560px]:gap-2.5">
      {cards}
    </div>
  );
}
