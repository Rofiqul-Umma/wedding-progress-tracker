import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { EmptyState, EmptyRow } from '@presentation/components/ui/EmptyState';
import { SegmentedFilter, type Segment } from '@presentation/components/ui/SegmentedFilter';
import { SortSelect } from '@presentation/components/ui/SortSelect';
import { Select } from '@presentation/components/ui/Select';
import { Card } from '@presentation/components/ui/Card';
import { Button } from '@presentation/components/ui/Button';
import { Row } from '@presentation/components/ui/Row';
import { Check } from '@presentation/components/ui/Check';
import { Avatar } from '@presentation/components/ui/Avatar';
import { ProgressBar } from '@presentation/components/ui/ProgressBar';
import { RowActions } from '@presentation/components/ui/RowActions';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav, useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useFormat } from '@presentation/hooks/useFormat';
import {
  useCategoryLabel,
  useCategoryFilterOptions,
} from '@presentation/hooks/useCategoryLabel';
import {
  spent,
  totalSpent,
  totalBudget,
  paidTotal,
  categoryRollup,
  maxCategoryValue,
  paidVendorEntries,
  paidShoppingItems,
  shoppingLineTotal,
  paidSeserahanItems,
  seserahanCost,
} from '@domain/services/budget';
import {
  guestMonetaryContribution,
  guestsCashTotal,
  guestsTransferTotal,
  guestsMonetaryTotal,
  guestsWithGiftsCount,
  guestsWithMonetaryContributions,
} from '@domain/services/progress';
import { guestContributions } from '@presentation/lib/guestContributions';
import { categoryColor } from '@domain/value-objects/status';
import { itemIcon } from '@domain/value-objects/icons';
import type { BudgetItem } from '@domain/entities/types';
import type { PreviewTarget } from '@presentation/state/UiStore';

type BudgetFilter = 'all' | 'unpaid' | 'paid';
type BudgetSort = 'amount-desc' | 'amount-asc' | 'name' | 'cat';

/**
 * A spend that lives on another page but counts toward this one's totals: a
 * paid vendor, a purchased shopping item, or a finished gift tray. Flattened to
 * the few fields the row needs so all sources can share one comparator and one
 * renderer.
 */
interface DerivedRow {
  id: string;
  name: string;
  category: string;
  /** Second line under the name, e.g. "Decor · 6 × $45". */
  meta: string;
  amount: number;
  icon: string;
  /** What clicking the row previews. */
  preview: PreviewTarget;
}

/**
 * Sorting by category compares the *displayed* label, so A–Z matches what the
 * reader sees — which differs between English and Indonesian.
 */
const comparators = (
  label: (raw?: string) => string,
): Record<BudgetSort, (a: BudgetItem, b: BudgetItem) => number> => ({
  'amount-desc': (a, b) => (+b.actual || 0) - (+a.actual || 0),
  'amount-asc': (a, b) => (+a.actual || 0) - (+b.actual || 0),
  name: (a, b) => (a.item || '').localeCompare(b.item || ''),
  cat: (a, b) => label(a.category).localeCompare(label(b.category)),
});

/** The same orderings as `comparators`, over the derived rows' own fields. */
const derivedComparators = (
  label: (raw?: string) => string,
): Record<BudgetSort, (a: DerivedRow, b: DerivedRow) => number> => ({
  'amount-desc': (a, b) => b.amount - a.amount,
  'amount-asc': (a, b) => a.amount - b.amount,
  name: (a, b) => a.name.localeCompare(b.name),
  cat: (a, b) => label(a.category).localeCompare(label(b.category)),
});

export function BudgetPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { go } = useNav();
  const { openForm, openPreview } = useUi();
  const { budgetForm } = useForms();
  const { togglePaid, deleteBudget } = usePlanActions();
  const { money } = useFormat();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [filter, setFilter] = useState<BudgetFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sort, setSort] = useState<BudgetSort>('amount-desc');

  const sp = totalSpent(state.budget, state.vendors, state.shopping, state.seserahan);
  const tb = totalBudget(state.wedding);
  const rem = tb - sp;
  const rollup = categoryRollup(
    state.budget,
    state.vendors,
    state.shopping,
    state.seserahan,
  );
  const maxCat = maxCategoryValue(rollup);

  // Spends the totals above already count but that live on other pages. Listing
  // them is what makes the Line Items column add up to the Spent figure.
  const fromShopping: DerivedRow[] = paidShoppingItems(state.shopping).map((i) => {
    const qty = Math.max(1, +i.qty || 1);
    return {
      id: i.id,
      name: i.name,
      category: i.category,
      meta: [catLabel(i.category), i.store, qty > 1 ? `${qty} × ${money(+i.price || 0)}` : '']
        .filter(Boolean)
        .join(' · '),
      amount: shoppingLineTotal(i),
      icon: itemIcon(i.icon, i.category),
      preview: { kind: 'shopping', id: i.id },
    };
  });
  const fromVendors: DerivedRow[] = paidVendorEntries(state.vendors).map(
    ({ vendor, amount }) => ({
      id: vendor.id,
      name: vendor.name,
      category: vendor.category,
      meta: [catLabel(vendor.category), t(`status.vendor.${vendor.status}`)]
        .filter(Boolean)
        .join(' · '),
      amount,
      icon: itemIcon(vendor.icon, vendor.category),
      preview: { kind: 'vendor', id: vendor.id },
    }),
  );
  const fromSeserahan: DerivedRow[] = paidSeserahanItems(state.seserahan).map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    meta: [catLabel(i.category), t('status.ses.finished')]
      .filter(Boolean)
      .join(' · '),
    amount: seserahanCost(i),
    icon: itemIcon(i.icon, i.category),
    preview: { kind: 'seserahan', id: i.id },
  }));
  // Derived rows are money already out the door, so they belong to All and Paid.
  const derivedShown = filter !== 'unpaid';
  const derivedCount = fromShopping.length + fromVendors.length + fromSeserahan.length;
  const categoryOptions = useCategoryFilterOptions('budget', [
    ...state.budget.map((b) => b.category),
    ...fromShopping.map((r) => r.category),
    ...fromVendors.map((r) => r.category),
    ...fromSeserahan.map((r) => r.category),
  ]);

  const counts: Record<BudgetFilter, number> = {
    all: state.budget.length + derivedCount,
    unpaid: state.budget.filter((b) => !b.paid).length,
    paid: state.budget.filter((b) => b.paid).length + derivedCount,
  };
  const segments: Segment<BudgetFilter>[] = [
    { value: 'all', label: t('common.all'), count: counts.all },
    { value: 'unpaid', label: t('budget.filterUnpaid'), count: counts.unpaid },
    { value: 'paid', label: t('budget.filterPaid'), count: counts.paid },
  ];

  const items = state.budget
    .filter((b) => filter === 'all' || (filter === 'paid' ? b.paid : !b.paid))
    .filter((b) => categoryFilter === 'all' || (b.category?.trim() || '') === categoryFilter)
    .sort(comparators(catLabel)[sort]);
  // The translated label is searchable alongside the stored one, so "attire"
  // finds a "Busana" line while the UI is in English.
  const visible = items.filter((b) =>
    matches(`${b.item} ${b.category} ${catLabel(b.category)}`),
  );

  const derivedVisible = (rows: DerivedRow[]) =>
    derivedShown
      ? rows
          .filter(
            (r) =>
              categoryFilter === 'all' || (r.category?.trim() || '') === categoryFilter,
          )
          .filter((r) => matches(`${r.name} ${r.category} ${r.meta}`))
          .sort(derivedComparators(catLabel)[sort])
      : [];
  const shoppingRows = derivedVisible(fromShopping);
  const vendorRows = derivedVisible(fromVendors);
  const seserahanRows = derivedVisible(fromSeserahan);
  const manualSubtotal = spent(visible);
  const anyRows = state.budget.length + derivedCount > 0;

  const guests = state.guests ?? [];
  const guestCash = guestsCashTotal(guests);
  const guestTransfer = guestsTransferTotal(guests);
  const guestReceived = guestsMonetaryTotal(guests);
  const guestGiftCount = guestsWithGiftsCount(guests);
  const contributingGuests = guestsWithMonetaryContributions(guests)
    .slice()
    .sort((a, b) => guestMonetaryContribution(b) - guestMonetaryContribution(a));
  const filteredContributingGuests = contributingGuests.filter((g) =>
    matches(`${g.name} ${g.category || ''} ${catLabel(g.category)} ${g.giftDescription || ''}`),
  );
  const fmtMoneyExact = (n: number) => money(n, Number.isInteger(n) ? 0 : 2);
  const netDelta = sp - guestReceived;

  return (
    <>
      <StatStrip
        items={[
          { label: t('budget.stripTotal'), value: money(tb) },
          { label: t('budget.stripSpent'), value: money(sp) },
          {
            label: rem < 0 ? t('budget.stripOver') : t('budget.stripRemaining'),
            value: money(Math.abs(rem)),
          },
          {
            label: t('budget.stripPaid'),
            value: money(
              paidTotal(state.budget, state.vendors, state.shopping, state.seserahan),
            ),
          },
          ...(guestReceived > 0
            ? [{ label: t('budget.stripFromGuests'), value: fmtMoneyExact(guestReceived) }]
            : []),
        ]}
      />

      {anyRows && (
        <div className="my-[18px] mb-1.5 flex flex-wrap items-center justify-between gap-2.5 max-[560px]:my-2.5 max-[560px]:mb-1 max-[560px]:flex-col max-[560px]:items-stretch max-[560px]:gap-2">
          <SegmentedFilter options={segments} value={filter} onChange={setFilter} />
          <div className="flex items-center gap-2 max-[560px]:grid max-[560px]:w-full max-[560px]:grid-cols-2">
            <Select
              id="budgetCategoryFilter"
              variant="compact"
              value={categoryFilter}
              aria-label={t('common.filterCategoryAria')}
              options={categoryOptions}
              containerClassName="max-[560px]:w-full"
              onChange={(e) => setCategoryFilter(e.target.value)}
            />
            <SortSelect
              id="budgetSort"
              label={t('common.sort')}
              value={sort}
              options={[
                { value: 'amount-desc', label: t('budget.sortAmountDesc') },
                { value: 'amount-asc', label: t('budget.sortAmountAsc') },
                { value: 'name', label: t('budget.sortName') },
                { value: 'cat', label: t('budget.sortCat') },
              ]}
              onChange={(v) => setSort(v as BudgetSort)}
            />
          </div>
        </div>
      )}

      <div
        className={`grid grid-cols-[1.6fr_1fr] items-start gap-[18px] max-[900px]:grid-cols-1 ${
          anyRows ? '' : 'mt-[18px]'
        }`}
      >
        <Card>
          <div className="flex items-center gap-2.5 px-[18px] pb-2.5 pt-4">
            <h3 className="text-[15px] font-bold">{t('budget.lineItems')}</h3>
            <span className="text-[13px] font-bold text-faint">{visible.length}</span>
            {visible.length > 0 && (
              <span className="ml-auto text-[14px] font-extrabold tnum">
                {money(manualSubtotal)}
              </span>
            )}
          </div>
          {!anyRows ? (
            <EmptyState
              icon="account_balance_wallet"
              title={t('budget.lineItems')}
              text={t('budget.emptyItems')}
              actionLabel={t('topbar.addExpense')}
              onAction={() => openForm(budgetForm())}
            />
          ) : visible.length ? (
            visible.map((b) => (
              <Row
                key={b.id}
                onActivate={() => openForm(budgetForm(b))}
                activateLabel={t('budget.editAria', { name: b.item })}
              >
                <Check
                  checked={b.paid}
                  onChange={() => togglePaid(b.id)}
                  label={`${b.paid ? t('budget.markUnpaid') : t('budget.markPaid')}: ${b.item}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-bold">{b.item}</div>
                  <div className="mt-0.5 truncate text-[12.5px] text-muted">
                    {catLabel(b.category)}
                    {b.estimated ? ` · ${t('budget.est', { amount: money(b.estimated) })}` : ''}
                  </div>
                </div>
                <div className="flex-none text-right text-[15px] font-extrabold tnum">
                  {money(b.actual || 0)}
                </div>
                <RowActions
                  onEdit={() => openForm(budgetForm(b))}
                  onDelete={() => deleteBudget(b.id)}
                  editLabel={t('budget.editAria', { name: b.item })}
                  deleteLabel={t('budget.deleteAria', { name: b.item })}
                  mobileHidden
                />
              </Row>
            ))
          ) : shoppingRows.length || vendorRows.length || seserahanRows.length ? null : (
            <EmptyRow>{t('budget.noFilter')}</EmptyRow>
          )}
          <DerivedGroup
            title={t('budget.fromShopping')}
            rows={shoppingRows}
            onOpen={openPreview}
          />
          <DerivedGroup
            title={t('budget.fromVendors')}
            rows={vendorRows}
            onOpen={openPreview}
          />
          <DerivedGroup
            title={t('budget.fromSeserahan')}
            rows={seserahanRows}
            onOpen={openPreview}
          />
        </Card>

        <div className="flex flex-col gap-[18px]">
          <Card pad>
            <div className="text-[15px] font-bold">{t('budget.byCategory')}</div>
            <div className="mb-4 mt-0.5 text-xs text-faint">{t('budget.byCategorySub')}</div>
            {rollup.length ? (
              rollup.map((c) => {
                const fill =
                  c.estimated > 0
                    ? Math.min(100, (c.actual / c.estimated) * 100)
                    : (c.actual / maxCat) * 100;
                return (
                  <div key={c.name} className="mb-[15px]">
                    <div className="mb-[7px] flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span
                          className="inline-block h-[9px] w-[9px] flex-none rounded-[3px]"
                          style={{ background: categoryColor(c.name) }}
                        />
                        {/* The bucket key stays raw — only its label is translated,
                            so the groupings and colors never shift with language. */}
                        <span className="min-w-0 truncate text-[13.5px] font-bold">{catLabel(c.name)}</span>
                      </div>
                      <span className="ml-auto text-[13px] font-semibold text-muted tnum">
                        {money(c.actual)}
                        {c.estimated > 0 && (
                          <span className="text-faint"> / {money(c.estimated)}</span>
                        )}
                      </span>
                    </div>
                    <ProgressBar
                      value={fill}
                      color={c.over ? 'var(--color-bad)' : 'var(--color-ink)'}
                      track="line"
                    />
                    {c.over ? (
                      <div className="mt-[5px] text-[11.5px] font-bold text-bad">
                        {t('budget.overTarget', { amount: money(c.actual - c.estimated) })}
                      </div>
                    ) : c.estimated > 0 && c.actual < c.estimated ? (
                      <div className="mt-[5px] text-[11.5px] font-semibold text-ok">
                        {t('budget.underTarget', { amount: money(c.estimated - c.actual) })}
                      </div>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-faint">{t('budget.noCategories')}</p>
            )}
          </Card>

          {(contributingGuests.length > 0 || guestGiftCount > 0) && (
            <Card>
              <div className="px-[18px] pb-3 pt-4">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-[15px] font-bold">{t('budget.fromGuests')}</h3>
                  <span className="text-[13px] font-bold text-faint">
                    {contributingGuests.length}
                  </span>
                  <span className="ml-auto text-[14px] font-extrabold text-ok tnum">
                    {fmtMoneyExact(guestReceived)}
                  </span>
                </div>
                <p className="mt-0.5 text-[12px] text-faint">{t('budget.fromGuestsSub')}</p>

                <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-panel p-3 text-xs">
                  <div>
                    <dt className="font-semibold text-muted">{t('budget.guestCash')}</dt>
                    <dd className="mt-0.5 text-[13.5px] font-bold tnum">
                      {fmtMoneyExact(guestCash)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-muted">{t('budget.guestTransfer')}</dt>
                    <dd className="mt-0.5 text-[13.5px] font-bold tnum">
                      {fmtMoneyExact(guestTransfer)}
                    </dd>
                  </div>
                  {guestGiftCount > 0 && (
                    <div>
                      <dt className="font-semibold text-muted">{t('budget.guestGifts')}</dt>
                      <dd className="mt-0.5 text-[13.5px] font-bold tnum">
                        {t('budget.guestGiftCount', { count: guestGiftCount })}
                      </dd>
                    </div>
                  )}
                  {sp > 0 && (
                    <div>
                      <dt className="font-semibold text-muted">
                        {netDelta < 0 ? t('budget.netSurplus') : t('budget.netCost')}
                      </dt>
                      <dd
                        className={`mt-0.5 text-[13.5px] font-bold tnum ${
                          netDelta < 0 ? 'text-ok' : ''
                        }`}
                      >
                        {fmtMoneyExact(Math.abs(netDelta))}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              {filteredContributingGuests.map((g) => {
                const total = guestMonetaryContribution(g);
                const summary = guestContributions(g, money)
                  .map(({ kind, detail }) =>
                    t('guests.contributionSummary', { type: t(`guests.${kind}`), detail }),
                  )
                  .join(' · ');
                return (
                  <Row
                    key={g.id}
                    onActivate={() => openPreview({ kind: 'guest', id: g.id })}
                    activateLabel={t('preview.viewAria', { name: g.name })}
                  >
                    <Avatar
                      color={categoryColor(g.category || g.name)}
                      letter={g.name[0] || '?'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14.5px] font-bold">{g.name}</div>
                      <div className="mt-0.5 truncate text-[12.5px] text-muted">{summary}</div>
                    </div>
                    <div className="flex-none text-right text-[15px] font-extrabold text-ok tnum">
                      +{fmtMoneyExact(total)}
                    </div>
                  </Row>
                );
              })}

              <div className="border-t border-line px-[18px] py-3">
                <Button
                  variant="ghost"
                  size="sm"
                  icon="groups"
                  onClick={() => go('guests')}
                  className="w-full justify-center"
                >
                  {t('budget.viewGuestList')}
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * A read-only block of spends owned by another page. No checkbox and no inline
 * edit/delete: these rows are paid by definition, and editing belongs to the
 * page that owns the item — clicking a row opens its preview, which carries
 * Edit and Delete of its own.
 */
function DerivedGroup({
  title,
  rows,
  onOpen,
}: {
  title: string;
  rows: DerivedRow[];
  onOpen: (target: PreviewTarget) => void;
}) {
  const { t } = useTranslation();
  const { money } = useFormat();
  if (!rows.length) return null;

  const subtotal = rows.reduce((sum, r) => sum + r.amount, 0);

  return (
    <>
      <div className="border-t border-line px-[18px] pb-1.5 pt-4">
        <div className="flex items-center gap-2.5">
          <h3 className="text-[15px] font-bold">{title}</h3>
          <span className="text-[13px] font-bold text-faint">{rows.length}</span>
          <span className="ml-auto text-[14px] font-extrabold tnum">{money(subtotal)}</span>
        </div>
        <p className="mt-0.5 text-[12px] text-faint">{t('budget.derivedNote')}</p>
      </div>
      {rows.map((r) => (
        <Row
          key={r.id}
          onActivate={() => onOpen(r.preview)}
          activateLabel={t('preview.viewAria', { name: r.name })}
        >
          <Avatar color={categoryColor(r.category)} icon={r.icon} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14.5px] font-bold">{r.name}</div>
            <div className="mt-0.5 truncate text-[12.5px] text-muted">{r.meta}</div>
          </div>
          <div className="flex-none text-right text-[15px] font-extrabold tnum">
            {money(r.amount)}
          </div>
        </Row>
      ))}
    </>
  );
}
