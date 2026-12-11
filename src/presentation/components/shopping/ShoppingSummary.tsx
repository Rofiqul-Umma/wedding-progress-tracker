import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { ProgressBar } from '@presentation/components/ui/ProgressBar';
import { cn } from '@presentation/lib/cn';
import itemsArt from './assets/shopping-items.webp';
import purchasedArt from './assets/shopping-purchased.webp';
import orderedArt from './assets/shopping-ordered.webp';
import spentArt from './assets/shopping-spent.webp';

interface ShoppingSummaryProps {
  total: number;
  purchased: number;
  purchasedPct: number;
  ordered: number;
  spent: string;
  unpricedPurchases: number;
}

export function ShoppingSummary({ total, purchased, purchasedPct, ordered, spent, unpricedPurchases }: ShoppingSummaryProps) {
  const { t } = useTranslation();
  const metrics = [
    { icon: 'shopping_bag', label: t('shopping.stripItems'), value: total, art: itemsArt },
    {
      icon: 'check_circle',
      label: t('shopping.stripPurchased'),
      value: `${purchased}/${total}`,
      art: purchasedArt,
      progress: purchasedPct,
    },
    { icon: 'hourglass_top', label: t('shopping.stripOrdered'), value: ordered, art: orderedArt },
    {
      icon: 'account_balance_wallet',
      label: t('shopping.stripSpent'),
      value: spent,
      art: spentArt,
      isAmount: true,
      unpriced: unpricedPurchases,
    },
  ];

  return (
    <dl className="shopping-summary grid grid-cols-4 gap-3.5">
      {metrics.map(({ icon, label, value, art, progress, isAmount, unpriced }) => (
        <div key={icon} className="shopping-metric relative flex min-w-0 flex-col gap-2 overflow-hidden rounded-card border border-line bg-app p-3.5 shadow-sm">
          <img src={art} alt="" width={256} height={256} className="overview-card-watermark shopping-metric-art pointer-events-none absolute right-0 bottom-0 object-contain" />
          <dt className="relative flex min-w-0 items-center gap-2 text-xs leading-tight font-bold text-muted">
            <span className="shopping-metric-icon grid shrink-0 place-items-center rounded-[9px] bg-panel text-ink">
              <Icon name={icon} size={16} />
            </span>
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </dt>
          <dd className={cn('shopping-metric-value relative leading-tight font-extrabold tracking-tight wrap-anywhere tnum', isAmount && 'shopping-metric-amount')}>
            {value}
            {progress !== undefined && (
              <ProgressBar
                ariaLabel={label}
                value={progress}
                color="var(--color-lime-2)"
                height={6}
                className="mt-1.5"
                animateOnMount={false}
              />
            )}
          </dd>
          {!!unpriced && <dd className="relative text-[11px] leading-snug text-muted">{t('shopping.unpriced', { count: unpriced })}</dd>}
        </div>
      ))}
    </dl>
  );
}
