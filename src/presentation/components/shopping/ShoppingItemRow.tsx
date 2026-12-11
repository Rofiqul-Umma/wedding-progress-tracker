import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingItem } from '@domain/entities/types';
import { shoppingLineTotal } from '@domain/services/budget';
import { itemIcon } from '@domain/value-objects/icons';
import { categoryColor } from '@domain/value-objects/status';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Icon } from '@presentation/components/ui/Icon';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { useFormat } from '@presentation/hooks/useFormat';
import { cn } from '@presentation/lib/cn';

interface ShoppingItemRowProps {
  item: ShoppingItem;
  compact: boolean;
  opensDialog: boolean;
  selected: boolean;
  onOpen: () => void;
}

export function ShoppingItemRow({ item, compact, opensDialog, selected, onOpen }: ShoppingItemRowProps) {
  const { t } = useTranslation();
  const descriptionId = useId();
  const { money } = useFormat();
  const categoryLabel = useCategoryLabel();
  const quantity = Math.max(1, +item.qty || 1);
  const quantityLabel = t('shopping.quantityValue', { count: quantity });
  const amount = shoppingLineTotal(item);
  const price = amount > 0 ? money(amount) : t('shopping.priceNotSet');
  const missingPrice = amount <= 0;
  const color = categoryColor(item.category);

  return (
    <li>
      <button
        id={`shopping-item-${item.id}`}
        type="button"
        aria-label={t('preview.viewAria', { name: item.name })}
        aria-describedby={descriptionId}
        aria-haspopup={opensDialog ? 'dialog' : undefined}
        aria-pressed={opensDialog ? undefined : selected}
        onClick={onOpen}
        className={cn(
          'shopping-row-grid grid min-h-12 w-full items-center rounded-[14px] text-left focus-visible:outline-2 focus-visible:-outline-offset-2',
          compact ? 'px-1.5 py-1.5' : 'px-3.5 py-2',
          selected ? 'bg-ink text-on-ink focus-visible:outline-on-ink' : 'hover:bg-panel focus-visible:outline-ink',
        )}
      >
        <span id={descriptionId} hidden>{quantityLabel}, {price}</span>
        <span className={cn('flex min-w-0 items-center gap-3', compact && 'gap-2')}>
          {item.image ? (
            <img src={item.image} alt="" className={cn('shrink-0 rounded-[11px] border border-line-2 object-cover', compact ? 'size-[30px]' : 'size-9')} />
          ) : (
            <Avatar color={color} icon={itemIcon(item.icon, item.category)} size={compact ? 30 : 36} />
          )}
          <span className="min-w-0 wrap-anywhere">
            <span className={cn('block leading-snug font-bold', compact ? 'text-[13px]' : 'text-sm')}>{item.name}</span>
            {compact ? (
              <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-[11.5px] text-muted tnum">
                <span>{quantityLabel}</span>
                <span className={cn(missingPrice && 'shopping-unpriced font-semibold')}>{price}</span>
              </span>
            ) : (
              <span className={cn('mt-0.5 block text-xs', selected ? 'text-on-ink/70' : 'text-muted')}>{categoryLabel(item.category) || '—'}</span>
            )}
          </span>
        </span>
        {compact ? (
          <Icon name="chevron_right" size={15} className="text-muted" />
        ) : (
          <>
            <span className="text-right text-[13px] tnum">{quantity}</span>
            <span className={cn('text-right text-[13px] font-semibold wrap-anywhere tnum', missingPrice && !selected && 'shopping-unpriced')}>{price}</span>
          </>
        )}
      </button>
    </li>
  );
}
