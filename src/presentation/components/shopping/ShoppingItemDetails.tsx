import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingItem } from '@domain/entities/types';
import { shoppingLineTotal } from '@domain/services/budget';
import { SHOP_ORDER, type ShoppingStatus } from '@domain/value-objects/status';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { useFormat } from '@presentation/hooks/useFormat';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import { cn } from '@presentation/lib/cn';
import { useUi } from '@presentation/state/UiStore';
import { Chip, type ChipVariant } from '@presentation/components/ui/Chip';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { Select } from '@presentation/components/ui/Select';

const STATUS_CHIP: Record<ShoppingItem['status'], ChipVariant> = {
  toBuy: 'gray',
  ordered: 'warn',
  purchased: 'lime',
};

function ShoppingStatusField({ status, onSave }: { status: ShoppingStatus; onSave: (status: ShoppingStatus) => void }) {
  const { t } = useTranslation();
  const selectId = useId();
  const [draft, setDraft] = useState(status);

  return (
    <div className="col-span-2 grid min-w-0 gap-1">
      <dt className="text-xs font-semibold text-muted"><label htmlFor={selectId}>{t('forms.shopping.status')}</label></dt>
      <dd>
        <form
          className={cn('grid items-end gap-2', draft !== status && 'grid-cols-[minmax(0,1fr)_auto]')}
          onSubmit={(event) => {
            event.preventDefault();
            if (draft !== status) onSave(draft);
          }}
        >
          <Select
            id={selectId}
            className="min-h-11"
            value={draft}
            options={SHOP_ORDER.map((value) => ({ value, label: t(`status.shop.${value}`) }))}
            onChange={(event) => setDraft(event.target.value as ShoppingStatus)}
          />
          {draft !== status && (
            <Button type="submit" variant="primary" size="sm" className="min-h-11">
              {t('common.save')}
            </Button>
          )}
        </form>
      </dd>
    </div>
  );
}

export function ShoppingItemDetails({ item, onChangeStatus }: {
  item: ShoppingItem;
  onChangeStatus?: (status: ShoppingStatus) => void;
}) {
  const { t } = useTranslation();
  const { money } = useFormat();
  const categoryLabel = useCategoryLabel();
  const { openImage } = useUi();
  const productUrl = safeExternalUrl(item.url);
  const amount = shoppingLineTotal(item);
  const priceNotSet = t('shopping.priceNotSet');
  const lineTotal = { label: t('shopping.lineTotal'), value: amount > 0 ? money(amount) : priceNotSet };
  const fields = [
    { label: t('forms.shopping.qty'), value: Math.max(1, +item.qty || 1) },
    { label: t('forms.shopping.price'), value: item.price > 0 ? money(item.price) : priceNotSet },
    { label: t('forms.shopping.category'), value: categoryLabel(item.category) || '—' },
    { label: t('forms.shopping.store'), value: item.store || '—' },
  ];
  if (!onChangeStatus) fields.push(lineTotal);

  return (
    <div className="grid gap-3.5">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {onChangeStatus ? (
          <ShoppingStatusField key={`${item.id}:${item.status}`} status={item.status} onSave={onChangeStatus} />
        ) : (
          <div className="grid min-w-0 gap-1">
            <dt className="text-xs font-semibold text-muted">{t('forms.shopping.status')}</dt>
            <dd><Chip variant={STATUS_CHIP[item.status]} dot>{t(`status.shop.${item.status}`)}</Chip></dd>
          </div>
        )}
        {fields.map(({ label, value }) => (
          <div key={label} className="grid min-w-0 gap-1">
            <dt className="text-xs font-semibold text-muted">{label}</dt>
            <dd className="text-sm font-semibold wrap-anywhere tnum">{value}</dd>
          </div>
        ))}
      </dl>
      {productUrl && (
        <a
          href={productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 min-w-0 items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Icon name="link" size={16} />
          {t('shopping.openLink')}
        </a>
      )}
      {item.notes && (
        <div className="grid min-w-0 gap-1">
          <h3 className="text-xs font-semibold text-muted">{t('forms.shopping.notes')}</h3>
          <p className="whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere">{item.notes}</p>
        </div>
      )}
      {item.image && (
        <button
          type="button"
          onClick={() => openImage(item.image, item.name)}
          className="block w-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <img src={item.image} alt={item.name} className="max-h-48 w-full rounded-xl border border-line-2 object-cover" />
        </button>
      )}
      {onChangeStatus && (
        <dl className="grid gap-1.5 border-t border-line pt-3">
          <dt className="text-xs font-semibold text-muted">{lineTotal.label}</dt>
          <dd className={cn('font-extrabold tracking-tight wrap-anywhere tnum', amount > 0 ? 'text-xl' : 'text-sm')}>
            {lineTotal.value}
          </dd>
        </dl>
      )}
    </div>
  );
}
