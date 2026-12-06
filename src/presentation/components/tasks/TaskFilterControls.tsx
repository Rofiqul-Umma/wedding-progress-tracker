import { useId, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { TASK_STAGES } from '@domain/value-objects/taskStage';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { IconButton } from '@presentation/components/ui/IconButton';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Select, type SelectOption } from '@presentation/components/ui/Select';
import {
  DEFAULT_TASK_FILTERS,
  type TaskFilter,
  type TaskFilterValues,
  type TaskSort,
} from '@presentation/lib/taskUtils';

interface FilterFieldsProps {
  values: TaskFilterValues;
  categoryOptions: readonly SelectOption[];
  onChange: (values: TaskFilterValues) => void;
  statusRef?: Ref<HTMLSelectElement>;
  inSheet?: boolean;
}

function TaskFilterFields({ values, categoryOptions, onChange, statusRef, inSheet }: FilterFieldsProps) {
  const { t } = useTranslation();
  const id = useId();
  const fields = [
    {
      key: 'category' as const,
      label: t('forms.task.cat'),
      ariaLabel: t('common.filterCategoryAria'),
      options: categoryOptions,
      change: (category: string) => onChange({ ...values, category }),
    },
    {
      key: 'status' as const,
      label: t('tasks.status'),
      ariaLabel: t('tasks.filterStatusAria'),
      options: [
        { value: 'all', label: t('tasks.allStatuses') },
        { value: 'open', label: t('tasks.stripOpen') },
        { value: 'overdue', label: t('tasks.filterOverdue') },
        ...TASK_STAGES.map((stage) => ({ value: stage, label: t(`tasks.stage.${stage}`) })),
      ],
      change: (status: string) => onChange({ ...values, status: status as TaskFilter }),
    },
    {
      key: 'sort' as const,
      label: t('tasks.sortAria'),
      ariaLabel: t('tasks.sortAria'),
      options: [
        { value: 'due', label: t('tasks.sortDue') },
        { value: 'stage', label: t('tasks.sortStage') },
        { value: 'title', label: t('tasks.sortTitle') },
      ],
      change: (sort: string) => onChange({ ...values, sort: sort as TaskSort }),
    },
  ];

  return fields.map(({ key, label, ariaLabel, options, change }) => {
    const fieldId = `${id}-${key}`;
    const select = (
      <Select
        key={key}
        id={fieldId}
        ref={key === 'status' ? statusRef : undefined}
        variant={inSheet ? 'default' : 'compact'}
        value={values[key]}
        aria-label={inSheet ? undefined : ariaLabel}
        options={options}
        containerClassName={inSheet ? undefined : 'task-filter'}
        onChange={(event) => change(event.target.value)}
      />
    );

    return inSheet ? (
      <div key={key} className="grid min-w-0 gap-1.5">
        <label htmlFor={fieldId} className="text-sm font-semibold text-ink">{label}</label>
        {select}
      </div>
    ) : select;
  });
}

interface FilterControlsProps extends FilterFieldsProps {
  compact: boolean;
  triggerRef: Ref<HTMLButtonElement>;
}

export function TaskFilterControls({ compact, triggerRef, ...fields }: FilterControlsProps) {
  const { t } = useTranslation();
  const { values, onChange } = fields;

  if (compact) {
    return <CompactTaskFilters {...fields} triggerRef={triggerRef} />;
  }

  return (
    <div className="task-filters">
      <TaskFilterFields {...fields} />
      {(values.status !== 'all' || values.category !== 'all') && (
        <button
          type="button"
          onClick={() => onChange({ ...values, status: 'all', category: 'all' })}
          className="inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border border-line-2 bg-app px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Icon name="close" size={14} />
          {t('tasks.clearFilters')}
        </button>
      )}
    </div>
  );
}

function CompactTaskFilters({
  triggerRef, values, categoryOptions, onChange,
}: FilterFieldsProps & { triggerRef: Ref<HTMLButtonElement> }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<TaskFilterValues | null>(null);
  const headingId = useId();
  const activeCount = Number(values.status !== 'all')
    + Number(values.category !== 'all')
    + Number(values.sort !== 'due');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={draft !== null}
        onClick={() => setDraft(values)}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-line-2 bg-app px-2.5 text-[13px] font-semibold text-ink hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Icon name="filter_list" size={16} />
        {t('tasks.filters.title')}
        {activeCount > 0 && (
          <span className="grid min-h-5 min-w-5 place-items-center rounded-full bg-lime-soft px-1 text-xs text-lime-ink tnum">
            {activeCount}
          </span>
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
              <h2 id={headingId} className="text-base font-bold text-ink">{t('tasks.filters.title')}</h2>
              <IconButton icon="close" label={t('common.close')} onClick={() => setDraft(null)} />
            </div>
            <TaskFilterFields values={draft} categoryOptions={categoryOptions} onChange={setDraft} inSheet />
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setDraft(DEFAULT_TASK_FILTERS)}>
                {t('tasks.clearFilters')}
              </Button>
              <Button type="submit" variant="primary">{t('tasks.filters.apply')}</Button>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  );
}
