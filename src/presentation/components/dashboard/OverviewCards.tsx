import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { ProgressBar } from '@presentation/components/ui/ProgressBar';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav } from '@presentation/state/NavStore';
import { useFormat } from '@presentation/hooks/useFormat';
import { daysUntil } from '@domain/services/schedule';
import { totalSpent, totalBudget, budgetUsedPct } from '@domain/services/budget';
import { tasksDone, openTasks, taskPct, sesDone, sesPct, shopBought, shopPct } from '@domain/services/progress';
import stationery from './assets/wedding-stationery.webp';

export function OverviewCards() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { go } = useNav();
  const { money, date } = useFormat();
  const { wedding, budget, vendors, tasks, seserahan, shopping } = state;
  const names = [wedding.p1.trim(), wedding.p2.trim()].filter(Boolean).join(' & ');
  const formattedDate = date(wedding.date, { month: 'long', day: 'numeric', year: 'numeric' });

  const daysLeft = daysUntil(wedding.date);
  const countdown =
    daysLeft === null
      ? t('overview.setDate')
      : daysLeft > 0
        ? t('overview.daysToGo', { count: daysLeft })
        : daysLeft === 0
          ? t('overview.today')
          : t('overview.married');

  const spent = totalSpent(budget, vendors, shopping, seserahan);
  const target = totalBudget(wedding);
  const overBudget = spent > target;
  const budgetPct = budgetUsedPct(wedding, budget, vendors, shopping, seserahan);
  const giftPct = sesPct(seserahan);
  const shoppingPct = shopPct(shopping);
  const metrics = [
    {
      key: 'budget',
      label: t('overview.budgetUsed'),
      value: `${budgetPct}%`,
      progress: budgetPct,
      caption: t('overview.budgetSub', { spent: money(spent), total: money(target) }),
      warning: overBudget ? t('overview.over', { amount: money(spent - target) }) : '',
    },
    {
      key: 'tasks',
      label: t('overview.tasksDone'),
      value: `${tasksDone(tasks)}/${tasks.length}`,
      progress: taskPct(tasks),
      caption: t('overview.stillOpen', { count: openTasks(tasks) }),
    },
    {
      key: 'gifts',
      label: t('overview.seserahan'),
      value: `${sesDone(seserahan)}/${seserahan.length}`,
      progress: giftPct,
      caption: seserahan.length
        ? t('overview.prepared', { pct: giftPct })
        : t('overview.noItems'),
    },
    {
      key: 'shopping',
      label: t('overview.shopping'),
      value: `${shopBought(shopping)}/${shopping.length}`,
      progress: shoppingPct,
      caption: shopping.length
        ? t('overview.bought', { pct: shoppingPct })
        : t('overview.noItems'),
    },
  ];

  return (
    <>
      <section
        aria-labelledby="dashboard-wedding-title"
        className="grid min-h-[clamp(9.5rem,20vw,12.625rem)] grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-center overflow-hidden rounded-card bg-[#f2facd] text-[#17181a]"
      >
        <div className="min-w-0 py-5 ps-6 max-[560px]:py-4 max-[560px]:ps-3.5">
          {names && (
            <p className="mb-1 text-[13px] font-bold text-[#3c4a0c] max-[560px]:text-xs">
              {t('overview.weddingPlan')}
            </p>
          )}
          <h2
            id="dashboard-wedding-title"
            className="text-[clamp(1.5rem,4.4vw,2.75rem)] font-extrabold leading-[1.06] tracking-tight [overflow-wrap:anywhere]"
          >
            {names || t('overview.weddingPlan')}
          </h2>
          <button
            type="button"
            onClick={() => go('settings')}
            className="mt-2 flex min-h-11 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md text-start text-xs font-bold text-[#3c4a0c] focus-visible:ring-2 focus-visible:ring-[#3c4a0c] focus-visible:outline-none max-[560px]:mt-1.5"
          >
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[#e0edab] px-2 py-1.5 hover:bg-[#d8e79a]">
              <Icon name="event_note" size={14} className="shrink-0" />
              {countdown}
            </span>
            <span className="leading-tight">{formattedDate || t('overview.addDate')}</span>
          </button>
        </div>
        <div className="relative h-full min-h-28" aria-hidden="true">
          <img
            src={stationery}
            alt=""
            width={960}
            height={640}
            className="absolute inset-e-0 top-1/2 h-[116%] w-full -translate-y-1/2 object-contain object-[85%_center] max-[560px]:h-full max-[560px]:object-center"
          />
        </div>
      </section>

      <dl className="mt-3 grid grid-cols-4 gap-px overflow-hidden rounded-xl border border-line bg-line max-[720px]:grid-cols-2">
        {metrics.map(({ key, label, value, progress, caption, warning }) => (
          <div key={key} className="flex min-w-0 flex-col gap-1 bg-app px-4 py-3 max-[560px]:px-3 max-[560px]:py-2.5">
            <dt className="text-xs font-bold text-muted">{label}</dt>
            <dd className="text-xl font-extrabold leading-tight tracking-tight tnum">{value}</dd>
            <dd className="mb-1 text-[11px] leading-snug text-muted [overflow-wrap:anywhere]">{caption}</dd>
            {warning && <dd className="mb-1 text-[11px] font-bold text-bad">{warning}</dd>}
            <dd className="mt-auto" aria-hidden="true">
              <ProgressBar
                value={progress}
                color={warning ? 'var(--color-bad)' : 'var(--color-lime-2)'}
                height={4}
                animateOnMount={false}
              />
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
