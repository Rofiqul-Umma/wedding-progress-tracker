import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { EmptyState, EmptyRow } from '@presentation/components/ui/EmptyState';
import { SegmentedFilter, type Segment } from '@presentation/components/ui/SegmentedFilter';
import { Card } from '@presentation/components/ui/Card';
import { Row } from '@presentation/components/ui/Row';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Chip, type ChipVariant } from '@presentation/components/ui/Chip';
import { Icon } from '@presentation/components/ui/Icon';
import { ProgressBar } from '@presentation/components/ui/ProgressBar';
import { RowActions } from '@presentation/components/ui/RowActions';
import { Select } from '@presentation/components/ui/Select';
import { usePlan } from '@presentation/state/PlanStore';
import { useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useFormat } from '@presentation/hooks/useFormat';
import {
  useCategoryLabel,
  useCategoryFilterOptions,
} from '@presentation/hooks/useCategoryLabel';
import {
  contentsProgress,
  effectiveSeserahanStatus,
  sesDone,
  sesPct,
} from '@domain/services/progress';
import { SES_ORDER, categoryColor } from '@domain/value-objects/status';
import { itemIcon } from '@domain/value-objects/icons';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import type { SeserahanStatus } from '@domain/value-objects/status';
import type { SeserahanItem } from '@domain/entities/types';

type SesFilter = 'all' | SeserahanStatus;

const STATUS_CHIP: Record<SeserahanStatus, ChipVariant> = {
  pending: 'gray',
  onProgress: 'warn',
  finished: 'lime',
};

export function SeserahanPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openForm, openPreview } = useUi();
  const { seserahanForm } = useForms();
  const { cycleSeserahan, deleteSeserahan } = usePlanActions();
  const { money } = useFormat();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [filter, setFilter] = useState<SesFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const items = state.seserahan;
  const total = items.length;
  const categoryOptions = useCategoryFilterOptions(
    'seserahan',
    items.map((i) => i.category),
  );

  if (!total) {
    return (
      <EmptyState
        icon="redeem"
        title={t('seserahan.emptyTitle')}
        text={t('seserahan.emptyText')}
        actionLabel={t('topbar.addItem')}
        onAction={() => openForm(seserahanForm())}
      />
    );
  }

  const counts: Record<SeserahanStatus, number> = {
    pending: items.filter((i) => effectiveSeserahanStatus(i) === 'pending').length,
    onProgress: items.filter((i) => effectiveSeserahanStatus(i) === 'onProgress').length,
    finished: items.filter((i) => effectiveSeserahanStatus(i) === 'finished').length,
  };
  const totalCost = items.reduce((a, i) => a + (+i.cost || 0), 0);
  const pct = sesPct(items);

  const segments: Segment<SesFilter>[] = [
    { value: 'all', label: t('common.all'), count: total },
    { value: 'pending', label: t('status.ses.pending'), count: counts.pending },
    { value: 'onProgress', label: t('status.ses.onProgress'), count: counts.onProgress },
    { value: 'finished', label: t('status.ses.finished'), count: counts.finished },
  ];

  const groups = SES_ORDER.filter((k) => filter === 'all' || k === filter).map((k) => ({
    key: k,
    label: t(`status.ses.${k}`),
    rows: items.filter(
      (i) =>
        effectiveSeserahanStatus(i) === k &&
        (categoryFilter === 'all' || (i.category?.trim() || '') === categoryFilter) &&
        // Contents are searchable too, so looking for "mukena" finds the tray
        // holding it rather than nothing at all. The translated category joins
        // the stored one, so "underwear" finds a "Pakaian Dalam" tray.
        matches(
          `${i.name} ${i.category || ''} ${catLabel(i.category)} ${i.notes || ''} ${i.contents
            .map((c) => c.name)
            .join(' ')}`,
        ),
    ),
  }));

  return (
    <>
      <StatStrip
        items={[
          { label: t('seserahan.stripItems'), value: total },
          { label: t('seserahan.stripPrepared'), value: `${sesDone(items)}/${total}` },
          { label: t('seserahan.stripProgress'), value: counts.onProgress },
          { label: t('seserahan.stripCommitted'), value: money(totalCost) },
        ]}
      />

      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5 max-[560px]:mb-2 max-[560px]:flex-col max-[560px]:items-stretch max-[560px]:gap-2">
        <SegmentedFilter options={segments} value={filter} onChange={setFilter} />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3 max-[560px]:w-full max-[560px]:justify-between max-[560px]:gap-2.5">
          <Select
            id="seserahanCategoryFilter"
            variant="compact"
            value={categoryFilter}
            aria-label={t('common.filterCategoryAria')}
            options={categoryOptions}
            containerClassName="max-[560px]:flex-1 max-[560px]:min-w-0"
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
          <div className="flex min-w-[140px] flex-[0_1_220px] items-center gap-2.5 max-[560px]:min-w-[84px] max-[560px]:flex-[0_0_96px] max-[560px]:gap-2">
            <ProgressBar
              value={pct}
              color="var(--color-lime-2)"
              height={9}
              className="flex-1"
            />
            <span className="text-[13px] font-bold tnum">{pct}%</span>
          </div>
        </div>
      </div>

      {filter === 'all' && groups.every((g) => g.rows.length === 0) ? (
        <EmptyRow>{t('seserahan.nothingStage')}</EmptyRow>
      ) : (
        groups.map((g) => (
          <div key={g.key}>
            <h3 className="mb-1 mt-5 text-base font-bold">
              {g.label}
              <span className="ml-1 inline-grid h-5 min-w-[20px] place-items-center rounded-full bg-panel px-1.5 align-middle text-[11px] font-bold text-muted">
                {g.rows.length}
              </span>
            </h3>
            {g.rows.length ? (
              <Card>
                {g.rows.map((item) => (
                  <SeserahanRow
                    key={item.id}
                    item={item}
                    onCycle={() => cycleSeserahan(item.id)}
                    onOpen={() => openPreview({ kind: 'seserahan', id: item.id })}
                    onEdit={() => openForm(seserahanForm(item))}
                    onDelete={() => deleteSeserahan(item.id)}
                  />
                ))}
              </Card>
            ) : (
              <EmptyRow>{t('seserahan.nothingStage')}</EmptyRow>
            )}
          </div>
        ))
      )}
    </>
  );
}

interface SeserahanRowProps {
  item: SeserahanItem;
  onCycle: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function SeserahanRow({ item, onCycle, onOpen, onEdit, onDelete }: SeserahanRowProps) {
  const { t } = useTranslation();
  const { money } = useFormat();
  const catLabel = useCategoryLabel();
  const color = categoryColor(item.category);
  const progress = contentsProgress(item);
  const qty = Math.max(1, +item.qty || 1);
  const meta = [
    qty > 1 ? `×${qty}` : '',
    progress ? `${progress.done}/${progress.total}` : '',
    catLabel(item.category) || t('seserahan.item'),
    item.notes,
  ]
    .filter(Boolean)
    .join(' · ');
  const status = effectiveSeserahanStatus(item);
  const safeUrl = safeExternalUrl(item.url);

  const statusChip = (
    <Chip variant={STATUS_CHIP[status]} dot>
      {t(`status.ses.${status}`)}
    </Chip>
  );

  return (
    <Row
      onActivate={onOpen}
      activateLabel={t('preview.viewAria', { name: item.name })}
      className="max-[380px]:flex-wrap"
    >
      {item.image ? (
        <img
          src={item.image}
          alt=""
          className="h-10 w-10 flex-none rounded-[11px] border border-line-2 object-cover"
        />
      ) : (
        <Avatar color={color} icon={itemIcon(item.icon, item.category)} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-[14.5px] font-bold">
          <span className="truncate">{item.name}</span>
          {qty > 1 && (
            <Chip variant="gray" className="max-[420px]:hidden">
              ×{qty}
            </Chip>
          )}
          {progress && (
            <Chip variant="gray" className="max-[420px]:hidden">
              {progress.done}/{progress.total}
            </Chip>
          )}
        </div>
        <div className="mt-0.5 truncate text-[12.5px] text-muted">{meta}</div>
      </div>
      {safeUrl && (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={t('seserahan.openLink')}
          aria-label={t('seserahan.openLink')}
          className="grid h-8 w-8 flex-none place-items-center rounded-[9px] border border-line-2 bg-app text-muted transition-colors hover:bg-panel hover:text-ink max-[560px]:hidden"
        >
          <Icon name="link" size={17} />
        </a>
      )}
      <div className="flex-none text-right max-[380px]:flex max-[380px]:basis-full max-[380px]:flex-wrap max-[380px]:items-center max-[380px]:justify-between max-[380px]:gap-1.5 max-[380px]:pl-[50px] max-[380px]:text-left">
        {(+item.cost || 0) > 0 && (
          <div className="mb-1 text-[14.5px] font-extrabold leading-none tnum max-[380px]:mb-0">
            {money(item.cost)}
          </div>
        )}
        {/* A bundle's status follows its checklist, so it is shown but not
            clickable — a button that silently does nothing is worse than none. */}
        {progress ? (
          <span title={t('seserahan.derivedAria', { name: item.name })}>{statusChip}</span>
        ) : (
          <button
            type="button"
            onClick={onCycle}
            title={t('seserahan.cycleAria', {
              name: item.name,
              status: t(`status.ses.${status}`),
            })}
            aria-label={t('seserahan.cycleAria', {
              name: item.name,
              status: t(`status.ses.${status}`),
            })}
            className="rounded-full transition-transform hover:-translate-y-px"
          >
            {statusChip}
          </button>
        )}
      </div>
      <RowActions
        onEdit={onEdit}
        onDelete={onDelete}
        editLabel={t('seserahan.editAria', { name: item.name })}
        deleteLabel={t('seserahan.deleteAria', { name: item.name })}
        mobileHidden
      />
    </Row>
  );
}
