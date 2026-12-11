import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingItem } from '@domain/entities/types';
import type { ShoppingStatus } from '@domain/value-objects/status';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { cn } from '@presentation/lib/cn';
import { hasActiveOverlay } from '@presentation/lib/overlayStack';
import { ShoppingItemDetails } from './ShoppingItemDetails';

interface ShoppingDetailPaneProps {
  item: ShoppingItem;
  split: boolean;
  compact: boolean;
  focusOnOpen: boolean;
  onChangeStatus: (status: ShoppingStatus) => void;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ShoppingDetailPane({ item, split, compact, focusOnOpen, onChangeStatus, onClose, onEdit, onDelete }: ShoppingDetailPaneProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (split && focusOnOpen) closeRef.current?.focus({ preventScroll: true });
  }, [split, focusOnOpen, item.id]);

  useEffect(() => {
    if (!split) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && !hasActiveOverlay()) onClose();
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [split, onClose]);

  const content = (
    <div className={cn(!split && 'p-4')}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h2 id={split ? undefined : headingId} className="min-w-0 text-base leading-snug font-bold wrap-anywhere">
          {split ? t('shopping.detailTitle') : item.name}
        </h2>
        <button
          ref={closeRef}
          type="button"
          aria-label={t('common.close')}
          onClick={onClose}
          className={cn('grid shrink-0 place-items-center rounded-lg border border-line-2 text-muted hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink', compact ? 'size-11' : 'size-8')}
        >
          <Icon name="close" size={17} />
        </button>
      </div>
      {split && (
        <div className="mb-3 grid gap-1">
          <p className="text-xs font-semibold text-muted">{t('forms.shopping.name')}</p>
          <p id={headingId} className="text-sm font-bold wrap-anywhere">{item.name}</p>
        </div>
      )}
      <ShoppingItemDetails item={item} onChangeStatus={onChangeStatus} />
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
        <Button icon="edit" size="sm" onClick={onEdit}>{t('common.edit')}</Button>
        <Button icon="delete" size="sm" variant="dangerGhost" onClick={onDelete}>{t('common.delete')}</Button>
      </div>
    </div>
  );

  return split ? (
    <aside
      aria-labelledby={headingId}
      className="shopping-aside sticky top-0 overflow-y-auto overscroll-contain border-s border-line ps-5"
    >
      {content}
    </aside>
  ) : (
    <ModalShell placement={compact ? 'center' : 'right'} labelledBy={headingId} onClose={onClose}>
      {content}
    </ModalShell>
  );
}
