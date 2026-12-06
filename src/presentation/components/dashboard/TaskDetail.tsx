import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { Chip } from '@presentation/components/ui/Chip';
import { ProgressBar } from '@presentation/components/ui/ProgressBar';
import { FormattedNoteContent } from '@presentation/components/notes/FormattedNoteContent';
import { usePlan } from '@presentation/state/PlanStore';
import { useUi, type TaskDetailVariant } from '@presentation/state/UiStore';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useFormat } from '@presentation/hooks/useFormat';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { isImageAttachment } from '@presentation/lib/attachments';
import { cn } from '@presentation/lib/cn';
import { downloadAttachment } from '@presentation/lib/dataUrl';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import { taskCountdown } from '@domain/services/schedule';
import { taskStage } from '@domain/value-objects/taskStage';
import type { Task } from '@domain/entities/types';

interface TaskDetailProps {
  task: Task | undefined;
  variant: TaskDetailVariant;
  /** Omit to hide the header edit button (e.g. when a preview footer owns editing). */
  onEdit?: (task: Task) => void;
  embedded?: boolean;
}

export function DashboardTaskDetail({ task, onEdit }: Omit<TaskDetailProps, 'variant'>) {
  return (
    <aside className="flex w-[306px] flex-none flex-col overflow-auto overscroll-contain border-l border-line px-[22px] pt-6 pr-[calc(1.375rem+var(--sa-right))] pb-[calc(2rem+var(--sa-bottom))] max-[1040px]:hidden">
      <div className="flex-none">
        <TaskDetail variant="dashboard" task={task} onEdit={onEdit} />
      </div>
    </aside>
  );
}

const SHORT_DATE: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: '2-digit',
};

export function TaskDetail({ task, variant, onEdit, embedded = false }: TaskDetailProps) {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openImage } = useUi();
  const { toggleTaskChecklistItem } = usePlanActions();
  const { date } = useFormat();
  const catLabel = useCategoryLabel();
  const descRef = useRef<HTMLDivElement>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [overflowTaskId, setOverflowTaskId] = useState<string | null>(null);

  const taskId = task?.id ?? null;
  const taskDescription = task?.description;
  const expanded = taskId !== null && expandedTaskId === taskId;
  const canExpand = expanded || (taskId !== null && overflowTaskId === taskId);

  useLayoutEffect(() => {
    if (variant !== 'dashboard' || !taskId || !taskDescription || expanded) return;
    const el = descRef.current;
    if (!el) return;

    const measure = () => {
      const overflows = el.scrollHeight > el.clientHeight + 1;
      setOverflowTaskId((prev) =>
        overflows ? taskId : prev === taskId ? null : prev,
      );
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [variant, taskId, taskDescription, expanded]);

  if (!task) {
    return (
      <>
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-lg font-bold">{t('detail.title')}</h3>
        </div>
        <p className="px-4 py-7 text-center text-[13.5px] text-faint">
          {t('detail.empty')}
        </p>
      </>
    );
  }

  const status = variant === 'preview'
    ? t(`tasks.stage.${taskStage(task)}`)
    : t(task.done ? 'detail.completed' : 'detail.statusProgress');
  const info = taskCountdown(task, state.wedding);
  const attachment = task.attachment;
  const safeUrl = safeExternalUrl(task.url);

  let big: string;
  let label: string;
  let numColor: string;
  let barColor: string;

  switch (info.kind) {
    case 'done':
      big = '✓';
      label = t('detail.completed');
      numColor = 'text-ok';
      barColor = 'var(--color-ok)';
      break;
    case 'none':
      big = '—';
      label = t('detail.noDue');
      numColor = 'text-ink';
      barColor = 'var(--color-line-2)';
      break;
    case 'overdue':
      big = String(info.days);
      label = t('detail.overdue', { count: info.days ?? 0 });
      numColor = 'text-bad';
      barColor = 'var(--color-bad)';
      break;
    case 'today':
      big = '0';
      label = t('detail.dueToday');
      numColor = 'text-warn';
      barColor = 'var(--color-warn)';
      break;
    default:
      big = String(info.days);
      label = t('detail.untilDue', { count: info.days ?? 0 });
      numColor = info.soon ? 'text-warn' : 'text-ink';
      barColor = info.soon ? 'var(--color-warn)' : 'var(--color-lime-2)';
      break;
  }

  let note = '';
  if (info.note) {
    if (info.note.kind === 'before')
      note = t('detail.noteBefore', { count: info.note.gap });
    else if (info.note.kind === 'onDay') note = t('detail.noteOnDay');
    else note = t('detail.noteAfter');
  }

  return (
    <>
      {!embedded && (
        <>
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-lg font-bold">{t('detail.title')}</h3>
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(task)}
                aria-label={t('detail.editAria', { name: task.title })}
                title={t('common.edit')}
                className="grid h-8 w-8 place-items-center rounded-[9px] border border-line-2 bg-app text-muted transition-colors hover:bg-panel hover:text-ink"
              >
                <Icon name="edit" size={18} />
              </button>
            )}
          </div>
          <Field label={t('detail.goalName')}>
            <span className="break-words text-[15px] font-bold">{task.title}</span>
          </Field>
        </>
      )}

      {task.description && (
        <Field label={t('tasks.description')}>
          {variant === 'preview' ? (
            <FormattedNoteContent
              content={task.description}
              variant="preview"
              onToggleChecklistLine={(lineIndex) => toggleTaskChecklistItem(task.id, lineIndex)}
            />
          ) : (
            <div className="rounded-[11px] border border-line bg-panel/60 px-3 py-2">
              <div
                ref={descRef}
                data-fade={(canExpand && !expanded) || undefined}
                className={cn(!expanded && 'goal-detail-desc-clamped')}
              >
                <FormattedNoteContent
                  content={task.description}
                  variant="card"
                  onToggleChecklistLine={(lineIndex) => toggleTaskChecklistItem(task.id, lineIndex)}
                />
              </div>
              {canExpand && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedTaskId(expanded ? null : task.id)}
                  className="mt-1.5 text-xs font-semibold text-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {expanded ? t('detail.showLess') : t('detail.showMore')}
                </button>
              )}
            </div>
          )}
        </Field>
      )}

      {!embedded && (
        <Field label={t('detail.status')}>
          <span>
            <Chip variant={task.done ? 'lime' : 'dark'}>
              {status}
            </Chip>
          </span>
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3.5">
        <Field label={t('detail.created')}>
          <span className="text-[13.5px] font-semibold">{task.created || '—'}</span>
        </Field>
        <Field label={t('detail.dueDate')}>
          <span className="text-[13.5px] font-semibold">
            {task.due ? date(task.due, SHORT_DATE) : '—'}
          </span>
        </Field>
      </div>

      <Field label={t('detail.goalTarget')}>
        <span className="text-[13.5px] font-semibold">
          {catLabel(task.cat) || t('detail.general')}
        </span>
      </Field>

      {safeUrl && (
        <Field label={t('detail.link')}>
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-w-0 items-center gap-1.5 truncate text-[13.5px] font-semibold text-info hover:underline"
          >
            <Icon name="link" size={16} />
            <span className="truncate">{task.url}</span>
          </a>
        </Field>
      )}

      {attachment && (
        <Field label={t('detail.attachment')}>
          {isImageAttachment(attachment) ? (
            <button
              type="button"
              onClick={() => openImage(attachment.data, attachment.name)}
              className="block w-full"
            >
              <img
                src={attachment.data}
                alt={attachment.name}
                className="max-h-40 w-full rounded-xl border border-line-2 object-cover"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => downloadAttachment(attachment)}
              className="flex min-h-8 min-w-0 max-w-full items-center gap-1.5 self-start py-1 text-[13.5px] font-semibold text-info hover:underline"
            >
              <Icon name="description" size={16} />
              <span className="truncate">{attachment.name}</span>
            </button>
          )}
        </Field>
      )}

      <div className="mt-1 border-t border-line pt-[18px]">
        <div className="text-xs font-semibold text-muted">{t('detail.countdown')}</div>
        <div className="my-2 flex items-baseline gap-[9px]">
          <span className={`text-[42px] font-extrabold leading-none tracking-tight tnum ${numColor}`}>
            {big}
          </span>
          <span className="text-[13px] font-semibold text-muted">{label}</span>
        </div>
        <ProgressBar value={info.urgency} color={barColor} track="line" className="mt-1.5" />
        {note && <p className="mt-[11px] text-[12.5px] text-faint">{note}</p>}
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-4 grid min-w-0 gap-1.5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      {children}
    </div>
  );
}
