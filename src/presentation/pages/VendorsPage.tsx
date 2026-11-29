import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { EmptyState, EmptyRow } from '@presentation/components/ui/EmptyState';
import { SegmentedFilter, type Segment } from '@presentation/components/ui/SegmentedFilter';
import { SortSelect } from '@presentation/components/ui/SortSelect';
import { Select } from '@presentation/components/ui/Select';
import { Card } from '@presentation/components/ui/Card';
import { Row } from '@presentation/components/ui/Row';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Chip } from '@presentation/components/ui/Chip';
import { RowActions } from '@presentation/components/ui/RowActions';
import { Icon } from '@presentation/components/ui/Icon';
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
import { effectiveVendorCost, vendorsTotal } from '@domain/services/budget';
import { vendorsBooked, vendorCategories } from '@domain/services/progress';
import { categoryColor } from '@domain/value-objects/status';
import { itemIcon } from '@domain/value-objects/icons';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import type { Vendor } from '@domain/entities/types';
import type { VendorStatus } from '@domain/value-objects/status';
import type { ChipVariant } from '@presentation/components/ui/Chip';

type VendorFilter = 'all' | VendorStatus;
type VendorSort = 'cost-desc' | 'cost-asc' | 'name' | 'cat';

const STATUS_CHIP: Record<VendorStatus, ChipVariant> = {
  paid: 'dark',
  deposit: 'warn',
  booked: 'lime',
  inquiry: 'gray',
};

/**
 * Sorting by category compares the *displayed* label, so A–Z matches what the
 * reader sees — which differs between English and Indonesian.
 */
const comparators = (
  label: (raw?: string) => string,
): Record<VendorSort, (a: Vendor, b: Vendor) => number> => ({
  'cost-desc': (a, b) => effectiveVendorCost(b) - effectiveVendorCost(a),
  'cost-asc': (a, b) => effectiveVendorCost(a) - effectiveVendorCost(b),
  name: (a, b) => (a.name || '').localeCompare(b.name || ''),
  cat: (a, b) => label(a.category).localeCompare(label(b.category)),
});

export function VendorsPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { gotoContact } = useNav();
  const { openForm, openPreview } = useUi();
  const { vendorForm } = useForms();
  const { deleteVendor } = usePlanActions();
  const { money } = useFormat();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [filter, setFilter] = useState<VendorFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sort, setSort] = useState<VendorSort>('cost-desc');
  const categoryOptions = useCategoryFilterOptions(
    'vendor',
    state.vendors.map((v) => v.category),
  );

  const strip = (
    <StatStrip
      items={[
        { label: t('vendors.stripVendors'), value: state.vendors.length },
        { label: t('vendors.stripCommitted'), value: money(vendorsTotal(state.vendors)) },
        { label: t('vendors.stripBooked'), value: vendorsBooked(state.vendors) },
        { label: t('vendors.stripCategories'), value: vendorCategories(state.vendors) },
      ]}
    />
  );

  if (!state.vendors.length) {
    return (
      <>
        {strip}
        <EmptyState
          icon="storefront"
          title={t('vendors.emptyTitle')}
          text={t('vendors.emptyText')}
          actionLabel={t('topbar.addVendor')}
          onAction={() => openForm(vendorForm())}
        />
      </>
    );
  }

  const counts: Record<VendorFilter, number> = {
    all: state.vendors.length,
    inquiry: state.vendors.filter((v) => v.status === 'inquiry').length,
    booked: state.vendors.filter((v) => v.status === 'booked').length,
    deposit: state.vendors.filter((v) => v.status === 'deposit').length,
    paid: state.vendors.filter((v) => v.status === 'paid').length,
  };
  const segments: Segment<VendorFilter>[] = [
    { value: 'all', label: t('common.all'), count: counts.all },
    { value: 'inquiry', label: t('status.vendor.inquiry'), count: counts.inquiry },
    { value: 'booked', label: t('status.vendor.booked'), count: counts.booked },
    { value: 'deposit', label: t('status.vendor.deposit'), count: counts.deposit },
    { value: 'paid', label: t('status.vendor.paid'), count: counts.paid },
  ];

  const list = state.vendors
    .filter((v) => filter === 'all' || v.status === filter)
    .filter((v) => categoryFilter === 'all' || (v.category?.trim() || '') === categoryFilter)
    .sort(comparators(catLabel)[sort]);

  const visible = list.filter((v) => {
    const linked = v.contactId && state.contacts.find((c) => c.id === v.contactId);
    // Item names are searchable too, so "engagement" finds the photographer
    // whose quote breaks out an engagement session. The translated category is
    // searchable alongside the stored one, so "photo" finds a
    // "Fotografer & Videografer" vendor while the UI is in English.
    const items = (v.items ?? []).map((i) => i.name).join(' ');
    return matches(
      `${v.name} ${v.category} ${catLabel(v.category)} ${v.contact || ''} ${linked ? linked.name : ''} ${items}`,
    );
  });

  return (
    <>
      {strip}
      <div className="my-[18px] mb-1.5 flex flex-wrap items-center justify-between gap-2.5 max-[560px]:my-2.5 max-[560px]:mb-1 max-[560px]:flex-col max-[560px]:items-stretch max-[560px]:gap-2">
        <SegmentedFilter options={segments} value={filter} onChange={setFilter} />
        <div className="flex items-center gap-2 max-[560px]:grid max-[560px]:w-full max-[560px]:grid-cols-2">
          <Select
            id="vendorCategoryFilter"
            variant="compact"
            value={categoryFilter}
            aria-label={t('common.filterCategoryAria')}
            options={categoryOptions}
            containerClassName="max-[560px]:w-full"
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
          <SortSelect
            id="vendorSort"
            label={t('common.sort')}
            value={sort}
            options={[
              { value: 'cost-desc', label: t('vendors.sortCostDesc') },
              { value: 'cost-asc', label: t('vendors.sortCostAsc') },
              { value: 'name', label: t('vendors.sortName') },
              { value: 'cat', label: t('vendors.sortCat') },
            ]}
            onChange={(v) => setSort(v as VendorSort)}
          />
        </div>
      </div>

      {visible.length ? (
        <Card>
          {visible.map((v) => {
            const color = categoryColor(v.category);
            const linked =
              (v.contactId && state.contacts.find((c) => c.id === v.contactId)) || null;
            const person = linked ? linked.name : v.contact || '—';
            const phone = linked ? linked.phone : v.phone;
            const meta = [phone, v.notes].filter(Boolean).join(' · ');
            const safeSocial = safeExternalUrl(v.social);
            return (
              <Row
                key={v.id}
                onActivate={() => openPreview({ kind: 'vendor', id: v.id })}
                activateLabel={t('preview.viewAria', { name: v.name })}
                className="max-[380px]:flex-wrap"
              >
                <Avatar color={color} icon={itemIcon(v.icon, v.category)} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-[14.5px] font-bold">
                    <span className="truncate">{v.name}</span>
                    <Chip variant="gray" className="max-[560px]:hidden">
                      {catLabel(v.category)}
                    </Chip>
                    {(v.items?.length ?? 0) > 0 && (
                      <Chip variant="gray" className="max-[560px]:hidden">
                        {t('vendors.itemCount', { count: v.items.length })}
                      </Chip>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted">
                    {linked ? (
                      <button
                        type="button"
                        onClick={() => gotoContact(linked.id)}
                        title={t('vendors.viewContact')}
                        className="inline-flex min-w-0 max-w-full items-center gap-[3px] font-bold text-info hover:underline"
                      >
                        <Icon name="link" size={15} />
                        <span className="truncate">{person}</span>
                      </button>
                    ) : (
                      <span className="truncate">{person}</span>
                    )}
                    {meta && <span className="min-w-0 truncate">· {meta}</span>}
                  </div>
                </div>
                <div className="flex-none text-right max-[380px]:flex max-[380px]:basis-full max-[380px]:flex-wrap max-[380px]:items-center max-[380px]:justify-between max-[380px]:gap-1.5 max-[380px]:pl-[50px] max-[380px]:text-left">
                  <div className="text-[15px] font-extrabold tnum">
                    {money(effectiveVendorCost(v))}
                  </div>
                  <div className="mt-[5px] max-[380px]:mt-0">
                    <Chip variant={STATUS_CHIP[v.status]}>
                      {t(`status.vendor.${v.status}`)}
                    </Chip>
                  </div>
                  {v.status === 'deposit' && (v.deposit ?? 0) > 0 && (
                    <div className="mt-[5px] text-[12px] font-bold text-warn tnum max-[380px]:mt-0 max-[380px]:basis-full">
                      {t('vendors.depositPaid', { amount: money(v.deposit || 0) })}
                    </div>
                  )}
                </div>
                {safeSocial && (
                  <a
                    href={safeSocial}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t('vendors.openSocial')}
                    aria-label={t('vendors.openSocial')}
                    className="grid h-8 w-8 flex-none place-items-center rounded-[9px] border border-line-2 bg-app text-muted transition-colors hover:bg-panel hover:text-ink max-[560px]:hidden"
                  >
                    <Icon name="public" size={17} />
                  </a>
                )}
                <RowActions
                  onEdit={() => openForm(vendorForm(v))}
                  onDelete={() => deleteVendor(v.id)}
                  editLabel={t('vendors.editAria', { name: v.name })}
                  deleteLabel={t('vendors.deleteAria', { name: v.name })}
                  mobileHidden
                />
              </Row>
            );
          })}
        </Card>
      ) : (
        <EmptyRow>{t('vendors.noFilter')}</EmptyRow>
      )}
    </>
  );
}
