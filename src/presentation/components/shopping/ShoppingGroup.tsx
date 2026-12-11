import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingItem } from '@domain/entities/types';
import { shoppingLineTotal, shoppingTotal } from '@domain/services/budget';
import type { ShoppingStatus } from '@domain/value-objects/status';
import { EmptyRow } from '@presentation/components/ui/EmptyState';
import { Icon } from '@presentation/components/ui/Icon';
import { useFormat } from '@presentation/hooks/useFormat';
import { ShoppingItemRow } from './ShoppingItemRow';

export interface ShoppingStatusGroup {
  status: ShoppingStatus;
  label: string;
  rows: ShoppingItem[];
}

interface ShoppingGroupProps {
  group: ShoppingStatusGroup;
  compact: boolean;
  opensDialog: boolean;
  initiallyOpen: boolean;
  selectedId?: string;
  onOpenItem: (id: string) => void;
  onCollapse: () => void;
}

export function ShoppingGroup({
  group, compact, opensDialog, initiallyOpen, selectedId, onOpenItem, onCollapse,
}: ShoppingGroupProps) {
  const { t } = useTranslation();
  const { money } = useFormat();
  const contentId = useId();
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const open = expanded ?? initiallyOpen;
  const { status, label, rows } = group;
  const showEstimate = open && status !== 'purchased' && rows.length > 0;
  const unpriced = showEstimate ? rows.filter((item) => shoppingLineTotal(item) <= 0).length : 0;

  function toggle() {
    setExpanded(!open);
    if (open) onCollapse();
  }

  return (
    <section className="border-b border-line last:border-b-0">
      <h3>
        <button
          id={`shopping-group-${status}`}
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={toggle}
          className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg py-1.5 text-left text-base font-bold wrap-anywhere hover:bg-panel focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
        >
          <span>{label}</span>
          <span className="text-xs text-muted tnum">{rows.length}</span>
          <Icon name={open ? 'expand_less' : 'expand_more'} size={15} className="text-muted" />
        </button>
      </h3>
      <div id={contentId} hidden={!open}>
        {showEstimate && (
          <dl className="mb-1 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs text-muted">
            <dt>{t('shopping.pendingEstimate')}</dt>
            <dd className="font-extrabold text-ink wrap-anywhere tnum">{money(shoppingTotal(rows))}</dd>
            {!!unpriced && <dd className="text-[11px]">{t('shopping.unpriced', { count: unpriced })}</dd>}
          </dl>
        )}
        {open && (rows.length ? (
          <ul aria-label={label} className="pb-1">
            {rows.map((item) => (
              <ShoppingItemRow
                key={item.id}
                item={item}
                compact={compact}
                opensDialog={opensDialog}
                selected={item.id === selectedId}
                onOpen={() => onOpenItem(item.id)}
              />
            ))}
          </ul>
        ) : <EmptyRow>{t('shopping.emptyStatus')}</EmptyRow>)}
      </div>
    </section>
  );
}
