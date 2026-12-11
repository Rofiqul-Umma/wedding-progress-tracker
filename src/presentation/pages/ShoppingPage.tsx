import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sortShoppingItems } from '@application/use-cases/shopping';
import { shoppingLineTotal, shoppingPaid } from '@domain/services/budget';
import { shopBought, shopPct } from '@domain/services/progress';
import { SHOP_ORDER, type ShoppingStatus } from '@domain/value-objects/status';
import { ShoppingDetailPane } from '@presentation/components/shopping/ShoppingDetailPane';
import { ShoppingFilters, type ShoppingFilterValues } from '@presentation/components/shopping/ShoppingFilters';
import { ShoppingGroup } from '@presentation/components/shopping/ShoppingGroup';
import { ShoppingSummary } from '@presentation/components/shopping/ShoppingSummary';
import { EmptyRow, EmptyState } from '@presentation/components/ui/EmptyState';
import { useCategoryFilterOptions, useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { useFormat } from '@presentation/hooks/useFormat';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useWorkspaceWidth } from '@presentation/hooks/useWorkspaceWidth';
import { useNav, useSearchMatch } from '@presentation/state/NavStore';
import { usePlan } from '@presentation/state/PlanStore';
import { useUi } from '@presentation/state/UiStore';

const COMPACT_WIDTH = 544;
const SPLIT_WIDTH = 940;
const DEFAULT_FILTERS: ShoppingFilterValues = { category: 'all', sort: 'status-recent' };

export function ShoppingPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openForm } = useUi();
  const { shoppingForm } = useForms();
  const { changeShoppingStatus, deleteShopping } = usePlanActions();
  const { money } = useFormat();
  const categoryLabel = useCategoryLabel();
  const { search } = useNav();
  const matches = useSearchMatch();

  const items = state.shopping;
  const { ref: workspaceRef, width } = useWorkspaceWidth(items.length > 0);
  const compact = width > 0 && width <= COMPACT_WIDTH;
  const canSplit = width >= SPLIT_WIDTH;
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  // Wide screens can show the first visible item until the user selects or closes the pane.
  const [detailId, setDetailId] = useState<string | null>();
  const categories = useCategoryFilterOptions('shopping', items.map((item) => item.category));

  const query = search.trim().toLowerCase();
  const activeCategory = categories.some((option) => option.value === filters.category)
    ? filters.category
    : 'all';
  const activeFilters: ShoppingFilterValues =
    activeCategory === filters.category ? filters : { ...filters, category: activeCategory };

  const matchingItems = items.filter((item) =>
    (activeCategory === 'all' || (item.category?.trim() || '') === activeCategory) &&
    matches(`${item.name} ${item.category || ''} ${categoryLabel(item.category)} ${item.store || ''} ${item.notes || ''}`),
  );

  const scopeKey = JSON.stringify([query, activeCategory]);
  const [prevScope, setPrevScope] = useState(scopeKey);
  const [prevCanSplit, setPrevCanSplit] = useState(canSplit);

  let nextDetailId = detailId;
  if (prevScope !== scopeKey) {
    setPrevScope(scopeKey);
    nextDetailId = undefined;
  }
  if (prevCanSplit !== canSplit) {
    setPrevCanSplit(canSplit);
    if (prevCanSplit && !canSplit && typeof nextDetailId === 'string') {
      nextDetailId = undefined;
    }
  }
  if (typeof nextDetailId === 'string' && !matchingItems.some((item) => item.id === nextDetailId)) {
    nextDetailId = null;
  }
  if (nextDetailId !== detailId) {
    setDetailId(nextDetailId);
  }

  if (!items.length) {
    return (
      <EmptyState
        icon="shopping_bag"
        title={t('shopping.emptyTitle')}
        text={t('shopping.emptyText')}
        actionLabel={t('topbar.addShopping')}
        onAction={() => openForm(shoppingForm())}
      />
    );
  }

  const purchased = items.filter((item) => item.status === 'purchased');
  const groups = SHOP_ORDER.map((status) => ({
    status,
    label: t(`status.shop.${status}`),
    rows: sortShoppingItems(matchingItems.filter((item) => item.status === status), activeFilters.sort),
  }));
  const searching = Boolean(query || activeCategory !== 'all');
  const firstAvailableGroup = groups.find(({ rows }) => rows.length > 0);
  const detail = nextDetailId === undefined && canSplit
    ? firstAvailableGroup?.rows[0]
    : matchingItems.find((item) => item.id === nextDetailId);
  const split = Boolean(detail && canSplit);

  function focusRow(id: string, status: ShoppingStatus) {
    requestAnimationFrame(() => {
      const row = document.getElementById(`shopping-item-${id}`);
      const group = document.getElementById(`shopping-group-${status}`);
      (row ?? group)?.focus();
    });
  }

  function closeDetail() {
    setDetailId(null);
    if (detail) focusRow(detail.id, detail.status);
  }

  function setStatus(id: string, status: ShoppingStatus) {
    if (!changeShoppingStatus(id, status)) return;
    setDetailId(null);
    focusRow(id, status);
  }

  return (
    <div ref={workspaceRef} className="shopping-workspace" data-compact={compact || undefined}>
      <div className="shopping-layout" data-split={split || undefined}>
        <div className="min-w-0">
          <ShoppingSummary
            total={items.length}
            purchased={shopBought(items)}
            purchasedPct={shopPct(items)}
            ordered={items.filter((item) => item.status === 'ordered').length}
            spent={money(shoppingPaid(items))}
            unpricedPurchases={purchased.filter((item) => shoppingLineTotal(item) <= 0).length}
          />
          <div className="sticky top-0 z-5 flex justify-end bg-app py-1.5">
            <ShoppingFilters
              values={activeFilters}
              categories={categories}
              onChange={(values) => {
                setFilters(values);
                setDetailId(undefined);
              }}
            />
          </div>
          {!compact && (
            <div className="shopping-row-grid mb-1 grid px-3.5 text-xs font-semibold text-muted" aria-hidden="true">
              <span>{t('shopping.item')}</span>
              <span className="text-right">{t('shopping.quantityShort')}</span>
              <span className="text-right">{t('shopping.lineTotal')}</span>
            </div>
          )}

          <div key={JSON.stringify([query, activeCategory])}>
            {!matchingItems.length && <EmptyRow>{t('shopping.noMatches')}</EmptyRow>}
            {groups.map((group) => (
              <ShoppingGroup
                key={group.status}
                group={group}
                compact={compact}
                initiallyOpen={searching ? group.rows.length > 0 : group.status === firstAvailableGroup?.status}
                selectedId={split ? detail?.id : undefined}
                opensDialog={!canSplit}
                onOpenItem={setDetailId}
                onCollapse={() => {
                  if (detail?.status === group.status) setDetailId(null);
                }}
              />
            ))}
          </div>
        </div>

        {detail && (
          <ShoppingDetailPane
            item={detail}
            split={split}
            compact={compact}
            focusOnOpen={typeof nextDetailId === 'string'}
            onChangeStatus={(status) => setStatus(detail.id, status)}
            onClose={closeDetail}
            onEdit={() => {
              if (!split) setDetailId(null);
              openForm(shoppingForm(detail));
            }}
            onDelete={() => {
              deleteShopping(detail.id);
              closeDetail();
            }}
          />
        )}
      </div>
    </div>
  );
}
