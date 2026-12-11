import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShoppingSort } from '@application/use-cases/shopping';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { IconButton } from '@presentation/components/ui/IconButton';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Select, type SelectOption } from '@presentation/components/ui/Select';

export interface ShoppingFilterValues {
  category: string;
  sort: ShoppingSort;
}

interface ShoppingFiltersProps {
  values: ShoppingFilterValues;
  categories: readonly SelectOption[];
  onChange: (values: ShoppingFilterValues) => void;
}

function FilterFields({ values, categories, onChange }: ShoppingFiltersProps) {
  const { t } = useTranslation();
  const id = useId();
  const fields = [
    {
      key: 'category' as const,
      label: t('forms.shopping.category'),
      options: categories,
      update: (category: string) => onChange({ ...values, category }),
    },
    {
      key: 'sort' as const,
      label: t('common.sort'),
      options: [
        { value: 'status-recent', label: t('shopping.sortRecentStatus') },
        { value: 'name-asc', label: t('shopping.sortNameAsc') },
        { value: 'name-desc', label: t('shopping.sortNameDesc') },
        { value: 'price-asc', label: t('shopping.sortPriceAsc') },
        { value: 'price-desc', label: t('shopping.sortPriceDesc') },
      ],
      update: (sort: string) => onChange({ ...values, sort: sort as ShoppingSort }),
    },
  ];

  return fields.map(({ key, label, options, update }) => {
    const fieldId = `${id}-${key}`;
    return (
      <div key={key} className="grid min-w-0 gap-1.5">
        <label htmlFor={fieldId} className="text-sm font-semibold text-ink">{label}</label>
        <Select
          id={fieldId}
          value={values[key]}
          options={options}
          containerClassName="min-w-0 max-w-full"
          onChange={(event) => update(event.target.value)}
        />
      </div>
    );
  });
}

export function ShoppingFilters({ values, categories, onChange }: ShoppingFiltersProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const [draft, setDraft] = useState<ShoppingFilterValues | null>(null);
  const applied = Number(values.category !== 'all') + Number(values.sort !== 'status-recent');

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={draft !== null}
        onClick={() => setDraft(values)}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-line-2 bg-app px-2.5 text-[13px] font-semibold text-ink hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Icon name="filter_list" size={16} />
        {t('shopping.filters')}
        {applied > 0 && (
          <span className="grid min-h-5 min-w-5 place-items-center rounded-full bg-lime-soft px-1 text-xs text-lime-ink">{applied}</span>
        )}
      </button>
      {draft && (
        <ModalShell labelledBy={headingId} onClose={() => setDraft(null)}>
          <form
            className="grid gap-4 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              onChange(draft);
              setDraft(null);
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id={headingId} className="text-base font-bold text-ink">{t('shopping.filters')}</h2>
              <IconButton icon="close" label={t('common.close')} onClick={() => setDraft(null)} />
            </div>
            <FilterFields values={draft} categories={categories} onChange={setDraft} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setDraft({ category: 'all', sort: 'status-recent' })}>
                {t('shopping.clearFilters')}
              </Button>
              <Button type="submit" variant="primary">{t('shopping.applyFilters')}</Button>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  );
}
