import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { taskOverviewStats } from '@domain/services/progress';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';
import type { TaskFilter } from '@presentation/lib/taskUtils';
import { TaskCalendarStrip } from './TaskCalendarStrip';

interface TaskOverviewBentoProps {
  tasks: readonly Task[];
  activeFilter: TaskFilter;
  compact?: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onSelectFilter: (next: TaskFilter) => void;
  onOpenTask: (id: string) => void;
}

type BreakdownKey = 'todo' | 'inProgress' | 'done' | 'overdue';

const BREAKDOWN_DOT: Record<BreakdownKey, string> = {
  todo: 'bg-faint',
  inProgress: 'bg-info',
  done: 'bg-ok',
  overdue: 'bg-bad',
};

export function TaskOverviewBento({
  tasks,
  activeFilter,
  compact,
  expanded,
  onToggleExpanded,
  onSelectFilter,
  onOpenTask,
}: TaskOverviewBentoProps) {
  const { t } = useTranslation();
  const stats = taskOverviewStats(tasks);

  const toggleFilter = (target: TaskFilter) => {
    onSelectFilter(activeFilter === target ? 'all' : target);
  };

  if (compact && !expanded) {
    return (
      <button
        type="button"
        onClick={onToggleExpanded}
        aria-expanded={false}
        className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-line px-1 py-2 text-left text-[13px] font-semibold hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <span className="sr-only">{t('tasks.overview.expand')}</span>
        <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 tnum">
          <span className="text-ink">{t('tasks.overview.compactOpen', { count: stats.open })}</span>
          {stats.overdue > 0 && (
            <span className="text-bad">{t('tasks.overview.compactOverdue', { count: stats.overdue })}</span>
          )}
        </span>
        <Icon name="expand_more" size={16} className="text-muted" />
      </button>
    );
  }

  if (!expanded) {
    const miniTotal = 18;
    const miniStats = taskOverviewStats(tasks, new Date(), miniTotal);
    return (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-app px-4 py-3 shadow-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            <div
              className="flex h-4 items-end gap-[3px]"
              role="img"
              aria-label={t('tasks.overview.chartAria', {
                todo: stats.todoPct,
                inProgress: stats.inProgressPct,
                done: stats.donePct,
              })}
            >
              {Array.from({ length: miniStats.ticks.todo }).map((_, i) => (
                <span key={`mt-${i}`} className="h-3.5 w-1 rounded-full bg-line-2" />
              ))}
              {Array.from({ length: miniStats.ticks.inProgress }).map((_, i) => (
                <span key={`mp-${i}`} className="h-4 w-1 rounded-full bg-info" />
              ))}
              {Array.from({ length: miniStats.ticks.done }).map((_, i) => (
                <span key={`md-${i}`} className="h-4 w-1 rounded-full bg-ok" />
              ))}
            </div>
            <span className="text-xs font-extrabold text-ink tnum">{stats.donePct}%</span>
          </div>

          <div className="inline-flex items-baseline gap-1.5">
            <span className="text-xs font-semibold text-muted">{t('tasks.stripOpen')}</span>
            <span className="text-sm font-extrabold text-ink tnum">{stats.open}</span>
          </div>

          <div className="inline-flex items-baseline gap-1.5">
            <span className="text-xs font-semibold text-muted">{t('tasks.stripCompleted')}</span>
            <span className="text-sm font-extrabold text-ok tnum">{stats.done}</span>
          </div>

          {stats.overdue > 0 && (
            <button
              type="button"
              onClick={() => toggleFilter('overdue')}
              aria-pressed={activeFilter === 'overdue'}
              className={cn(
                'inline-flex items-baseline gap-1.5 rounded-lg px-2 py-0.5 text-xs font-bold transition-colors',
                activeFilter === 'overdue'
                  ? 'bg-bad text-white'
                  : 'bg-bad-soft text-bad hover:opacity-85',
              )}
            >
              <span>{t('tasks.stripOverdue')}</span>
              <span className="tnum">{stats.overdue}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded="false"
          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-line-2 bg-panel/60 px-2.5 py-1 text-xs font-semibold text-ink-2 transition-colors hover:bg-panel hover:text-ink"
        >
          <Icon name="expand_more" size={16} />
          {t('tasks.overview.expand')}
        </button>
      </div>
    );
  }

  const breakdownItems: {
    key: BreakdownKey;
    label: string;
    count: number;
    pct: number;
  }[] = [
    { key: 'todo', label: t('tasks.stage.todo'), count: stats.todo, pct: stats.todoPct },
    {
      key: 'inProgress',
      label: t('tasks.stage.inProgress'),
      count: stats.inProgress,
      pct: stats.inProgressPct,
    },
    { key: 'done', label: t('tasks.stage.done'), count: stats.done, pct: stats.donePct },
    {
      key: 'overdue',
      label: t('tasks.stripOverdue'),
      count: stats.overdue,
      pct: stats.overduePct,
    },
  ];

  return (
    <div className="task-bento mb-4">
      <div className="task-bento-grid">
        {/* Left column: Task Status Overview tick chart + clickable 2x2 Status Breakdown */}
        <div className="flex min-w-0 flex-col justify-between rounded-card border border-line bg-app p-4 shadow-sm max-[560px]:p-3.5">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold tracking-tight text-ink">
                {t('tasks.overview.title')}
              </h2>
              <button
                type="button"
                onClick={onToggleExpanded}
                aria-expanded="true"
                aria-label={t('tasks.overview.collapse')}
                title={t('tasks.overview.collapse')}
                className="grid h-7 w-7 flex-none place-items-center rounded-lg border border-line-2 bg-panel/60 text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <Icon name="expand_less" size={16} />
              </button>
            </div>

            {/* Segment percentages row */}
            <div className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold tnum">
              <span className="inline-flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-full bg-faint" />
                {t('tasks.stage.todo')} {stats.todoPct}%
              </span>
              <span className="inline-flex items-center gap-1.5 text-info">
                <span className="h-2 w-2 rounded-full bg-info" />
                {t('tasks.stage.inProgress')} {stats.inProgressPct}%
              </span>
              <span className="inline-flex items-center gap-1.5 text-ok">
                <span className="h-2 w-2 rounded-full bg-ok" />
                {t('tasks.stage.done')} {stats.donePct}%
              </span>
            </div>

            {/* Vertical 32-tick distribution bar */}
            <div
              className="task-tick-bar mb-4"
              role="img"
              aria-label={t('tasks.overview.chartAria', {
                todo: stats.todoPct,
                inProgress: stats.inProgressPct,
                done: stats.donePct,
              })}
            >
              {stats.total === 0 ? (
                Array.from({ length: 32 }).map((_, i) => (
                  <span key={`empty-${i}`} className="task-tick" data-stage="empty" />
                ))
              ) : (
                <>
                  {Array.from({ length: stats.ticks.todo }).map((_, i) => (
                    <span key={`todo-${i}`} className="task-tick" data-stage="todo" />
                  ))}
                  {Array.from({ length: stats.ticks.inProgress }).map((_, i) => (
                    <span key={`prog-${i}`} className="task-tick" data-stage="inProgress" />
                  ))}
                  {Array.from({ length: stats.ticks.done }).map((_, i) => (
                    <span key={`done-${i}`} className="task-tick" data-stage="done" />
                  ))}
                </>
              )}
            </div>
          </div>

          <div>
            <div className="mb-2 text-[12px] font-bold text-ink-2">
              {t('tasks.overview.breakdown')}
            </div>
            <div className="task-breakdown-grid">
              {breakdownItems.map((item) => {
                const pressed = activeFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={pressed}
                    aria-label={t('tasks.overview.filterBy', { label: item.label })}
                    onClick={() => toggleFilter(item.key)}
                    className={cn(
                      'flex min-w-0 flex-col justify-between rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                      pressed
                        ? 'border-ink bg-panel shadow-sm'
                        : 'border-line bg-panel/45 hover:border-line-2 hover:bg-panel',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-muted">
                      <span
                        aria-hidden="true"
                        className={cn('h-2 w-2 rounded-full', BREAKDOWN_DOT[item.key])}
                      />
                      <span className="min-w-0 wrap-anywhere">{item.label}</span>
                    </span>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <span className="text-[11px] font-semibold text-faint tnum">
                        {item.pct}%
                      </span>
                      <span className="min-w-0 text-right text-[13.5px] font-extrabold text-ink wrap-anywhere tnum">
                        {t('tasks.overview.taskCount', { count: item.count })}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right column: 3 KPI cards + interactive 7-day Task Calendar */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="task-kpi-grid">
            <button
              type="button"
              onClick={() => toggleFilter('done')}
              aria-pressed={activeFilter === 'done'}
              className={cn(
                'flex min-w-0 flex-col justify-between rounded-card border bg-app p-3.5 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                activeFilter === 'done'
                  ? 'border-ink bg-panel/40'
                  : 'border-line hover:border-line-2',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-xs font-semibold text-muted">
                    {t('tasks.stripCompleted')}
                  </span>
                  <span className="text-[22px] font-extrabold leading-tight tracking-tight text-ink tnum">
                    {stats.done}
                  </span>
                </div>
                <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-ok-soft text-ok">
                  <Icon name="check_circle" size={17} />
                </span>
              </div>
              <div className="mt-1.5 text-[11px] font-semibold text-ok tnum">
                {t('tasks.overview.completedSub', { pct: stats.donePct })}
              </div>
            </button>

            <button
              type="button"
              onClick={() => toggleFilter('open')}
              aria-pressed={activeFilter === 'open'}
              className={cn(
                'flex min-w-0 flex-col justify-between rounded-card border bg-app p-3.5 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                activeFilter === 'open'
                  ? 'border-ink bg-panel/40'
                  : 'border-line hover:border-line-2',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                {/* Keep <span>Open</span> + <span>{stats.open}</span> as direct siblings so stat('Open') always resolves cleanly */}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-xs font-semibold text-muted">
                    {t('tasks.stripOpen')}
                  </span>
                  <span className="text-[22px] font-extrabold leading-tight tracking-tight text-ink tnum">
                    {stats.open}
                  </span>
                </div>
                <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-warn-soft text-warn">
                  <Icon name="hourglass_top" size={17} />
                </span>
              </div>
              <div
                className={cn(
                  'mt-1.5 text-[11px] font-semibold tnum',
                  stats.overdue > 0 ? 'text-bad' : 'text-muted',
                )}
              >
                {stats.overdue > 0
                  ? t('tasks.overview.openSubOverdue', { count: stats.overdue })
                  : t('tasks.overview.openSubOnTrack')}
              </div>
            </button>

            <div className="flex min-w-0 flex-col justify-between rounded-card border border-line bg-app p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-xs font-semibold text-muted">
                    {t('tasks.overview.upcoming')}
                  </span>
                  <span className="text-[22px] font-extrabold leading-tight tracking-tight text-ink tnum">
                    {stats.upcoming14d}
                  </span>
                </div>
                <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-info-soft text-info">
                  <Icon name="notifications" size={17} />
                </span>
              </div>
              <div className="mt-1.5 text-[11px] font-semibold text-muted">
                {t('tasks.overview.upcomingSub')}
              </div>
            </div>
          </div>

          <TaskCalendarStrip tasks={tasks} onOpenTask={onOpenTask} />
        </div>
      </div>
    </div>
  );
}
