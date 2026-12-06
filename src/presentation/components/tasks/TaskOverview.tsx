import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { taskOverviewStats } from '@domain/services/progress';
import { toLocalISODate } from '@domain/services/schedule';
import { TASK_STAGES } from '@domain/value-objects/taskStage';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';
import type { TaskFilter } from '@presentation/lib/taskUtils';
import { TaskDeadlines } from './TaskDeadlines';

interface TaskOverviewProps {
  tasks: readonly Task[];
  activeFilter: TaskFilter;
  compact: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onSelectFilter: (next: TaskFilter) => void;
  onOpenTask: (id: string) => void;
}

const STAGE_STYLE = {
  todo: { dot: 'bg-faint', text: 'text-muted' },
  inProgress: { dot: 'bg-info', text: 'text-info' },
  done: { dot: 'bg-ok', text: 'text-ok' },
};

const FILTER_BUTTON =
  'flex items-center rounded-lg px-2 py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink hover:bg-panel';

export function TaskOverview({
  tasks,
  activeFilter,
  compact,
  expanded,
  onToggleExpanded,
  onSelectFilter,
  onOpenTask,
}: TaskOverviewProps) {
  const { t } = useTranslation();
  const stats = taskOverviewStats(tasks);
  const detailsId = useId();
  const toggleTitle = compact
    ? t(expanded ? 'tasks.overview.collapse' : 'tasks.overview.expand')
    : t('tasks.overview.breakdown');
  const stages = TASK_STAGES.map((stage) => ({
    stage,
    label: t(`tasks.stage.${stage}`),
    count: stats[stage],
    pct: stats[`${stage}Pct`],
  }));

  function toggleFilter(target: TaskFilter) {
    onSelectFilter(activeFilter === target ? 'all' : target);
  }

  return (
    <section className={cn('mb-3', (!compact || expanded) && 'rounded-card border border-line bg-app')}>
      <div className={cn(
        'flex flex-wrap items-center justify-between gap-x-3 gap-y-2',
        compact ? 'px-2' : 'px-3.5',
        (expanded || !compact) ? 'py-2.5' : 'border-b border-line',
      )}>
        <div className="min-w-0 flex-[1_1_20rem]">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            {(!compact || expanded) && (
              <h2 className="text-sm font-bold text-ink">{t('tasks.overview.title')}</h2>
            )}
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={onToggleExpanded}
              className={cn(
                'flex min-h-9 items-center justify-between gap-1.5 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                compact && 'min-h-11',
                compact && !expanded && 'w-full',
              )}
            >
              {compact && !expanded ? (
                <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[13px] font-semibold tnum">
                  <span className="sr-only">{toggleTitle}</span>
                  <span>{t('tasks.overview.compactOpen', { count: stats.open })}</span>
                  {stats.overdue > 0 && (
                    <span className="text-bad">{t('tasks.overview.compactOverdue', { count: stats.overdue })}</span>
                  )}
                </span>
              ) : (
                <span className="text-xs font-semibold text-muted">{toggleTitle}</span>
              )}
              <Icon name={expanded ? 'expand_less' : 'expand_more'} size={16} className="text-muted" />
            </button>
          </div>

          {(!compact || expanded) && (
            <div
              role="img"
              aria-label={t('tasks.overview.chartAria', {
                todo: stats.todoPct,
                inProgress: stats.inProgressPct,
                done: stats.donePct,
              })}
            >
              <div aria-hidden="true" className="mb-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold tnum">
                {stages.map(({ stage, label, pct }) => (
                  <span key={stage} className={cn('inline-flex items-center gap-1.5', STAGE_STYLE[stage].text)}>
                    <span className={cn('size-2 shrink-0 rounded-full', STAGE_STYLE[stage].dot)} />
                    {label} {pct}%
                  </span>
                ))}
              </div>
              <div className="task-tick-bar" aria-hidden="true">
                {stages.map(({ stage }) => Array.from({ length: stats.ticks[stage] }, (_, index) => (
                  <span key={`${stage}-${index}`} className="task-tick" data-stage={stage} />
                )))}
              </div>
            </div>
          )}
        </div>

        {(!compact || expanded) && (
          <div className="flex shrink-0 flex-wrap items-center gap-1 self-center border-s border-line ps-2">
            {([
              { status: 'open', label: t('tasks.stripOpen'), count: stats.open },
              { status: 'overdue', label: t('tasks.stripOverdue'), count: stats.overdue },
            ] as const).map(({ status, label, count }) => (
              <button
                key={status}
                type="button"
                aria-pressed={activeFilter === status}
                onClick={() => toggleFilter(status)}
                className={cn(FILTER_BUTTON, 'flex-col items-start gap-0', activeFilter === status && 'bg-lime-soft')}
              >
                <span className="text-xs font-semibold text-muted">{label}</span>
                <span className={cn('text-lg leading-tight font-extrabold tnum', status === 'overdue' && (count ? 'text-bad' : 'text-muted'))}>
                  {count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div id={detailsId} hidden={!expanded} className="border-t border-line px-2 py-1.5 sm:px-3">
        <div className="flex flex-wrap gap-x-1 gap-y-0.5">
          {stages.map(({ stage, label, count }) => (
            <button
              key={stage}
              type="button"
              aria-pressed={activeFilter === stage}
              aria-label={t('tasks.overview.filterByCount', { label, count })}
              onClick={() => toggleFilter(stage)}
              className={cn(FILTER_BUTTON, 'gap-1.5 text-xs font-semibold text-muted', activeFilter === stage && 'bg-lime-soft text-ink')}
            >
              <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', STAGE_STYLE[stage].dot)} />
              {label}
              <span className="font-bold text-ink tnum">{count}</span>
            </button>
          ))}
        </div>
      </div>

      {(!compact || expanded) && (
        <TaskDeadlines tasks={tasks} todayIso={toLocalISODate(new Date())} onOpenTask={onOpenTask} />
      )}
    </section>
  );
}
