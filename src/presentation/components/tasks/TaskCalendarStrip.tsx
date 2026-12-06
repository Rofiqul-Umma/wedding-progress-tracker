import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import {
  addDaysLocal,
  buildTaskCalendarWindow,
  nearestTaskDueDate,
  toLocalISODate,
} from '@domain/services/schedule';
import { categoryColor } from '@domain/value-objects/status';
import { Icon } from '@presentation/components/ui/Icon';
import { useFormat } from '@presentation/hooks/useFormat';
import { cn } from '@presentation/lib/cn';

interface TaskCalendarStripProps {
  tasks: readonly Task[];
  onOpenTask: (id: string) => void;
}

const SHORT_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
const MAX_PILLS_PER_DAY = 3;

export function TaskCalendarStrip({ tasks, onOpenTask }: TaskCalendarStripProps) {
  const { t } = useTranslation();
  const { date } = useFormat();
  const todayIso = toLocalISODate(new Date());
  const defaultStart = addDaysLocal(todayIso, -2);

  const [startIso, setStartIso] = useState(defaultStart);
  const [expandedDayIso, setExpandedDayIso] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const calendarTasks = useMemo(
    () => showCompleted ? tasks : tasks.filter((task) => !task.done),
    [showCompleted, tasks],
  );

  const days = useMemo(
    () => buildTaskCalendarWindow(calendarTasks, startIso, 7),
    [calendarTasks, startIso],
  );
  const windowHasTasks = days.some((d) => d.tasks.length > 0);
  const nearestDue = useMemo(() => nearestTaskDueDate(calendarTasks), [calendarTasks]);
  const isDefaultWindow = startIso === defaultStart;

  const firstLabel = days[0] ? date(days[0].iso, SHORT_DATE) : '';
  const lastLabel = days[days.length - 1] ? date(days[days.length - 1].iso, SHORT_DATE) : '';

  return (
    <div className="task-calendar mt-2.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="text-[14px] font-bold tracking-tight text-ink">
            {t('tasks.calendar.title')}
          </h3>
          {firstLabel && lastLabel && (
            <span aria-live="polite" className="text-[11.5px] font-semibold text-faint tnum">
              {firstLabel} – {lastLabel}
            </span>
          )}
        </div>
        <div className="task-calendar-nav flex items-center gap-1">
          <button
            type="button"
            onClick={() => setStartIso((prev) => addDaysLocal(prev, -7))}
            aria-label={t('tasks.calendar.prev')}
            className="grid h-7 w-7 place-items-center rounded-lg border border-line-2 bg-app text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Icon name="chevron_left" size={16} />
          </button>
          <button
            type="button"
            onClick={() => setStartIso(defaultStart)}
            disabled={isDefaultWindow}
            className={cn(
              'min-h-7 rounded-lg border border-line-2 px-2 text-[11.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
              isDefaultWindow
                ? 'cursor-default bg-panel text-faint'
                : 'bg-app text-ink-2 hover:bg-panel hover:text-ink',
            )}
          >
            {t('tasks.calendar.today')}
          </button>
          <button
            type="button"
            onClick={() => setStartIso((prev) => addDaysLocal(prev, 7))}
            aria-label={t('tasks.calendar.next')}
            className="grid h-7 w-7 place-items-center rounded-lg border border-line-2 bg-app text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Icon name="chevron_right" size={16} />
          </button>
        </div>
      </div>

      <div className="task-calendar-grid rounded-lg border border-line">
        {days.map((day) => {
          const expanded = expandedDayIso === day.iso;
          const visibleTasks = expanded
            ? day.tasks
            : day.tasks.slice(0, MAX_PILLS_PER_DAY);
          const hiddenCount = day.tasks.length - visibleTasks.length;

          return (
            <div
              key={day.iso}
              data-today={day.isToday || undefined}
              className="task-calendar-col"
            >
              <div className="task-calendar-day-head">
                <time
                  dateTime={day.iso}
                  aria-current={day.isToday ? 'date' : undefined}
                  className={cn(
                    'inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold tnum',
                    day.isToday
                      ? 'bg-ink text-on-ink'
                      : day.isPast
                        ? 'text-faint'
                        : 'text-muted',
                  )}
                >
                  {date(day.iso, SHORT_DATE)}
                </time>
              </div>

              <div className="flex min-w-0 flex-col gap-1">
                {visibleTasks.map((task) => {
                  const color = categoryColor(task.cat);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      title={task.title}
                      className={cn(
                        'group flex w-full min-w-0 items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left text-[11.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink',
                        day.isToday
                          ? 'border-ink bg-ink text-on-ink'
                          : 'border-line-2 bg-panel/70 text-ink hover:border-muted hover:bg-panel',
                        task.done && 'opacity-65 line-through',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 flex-none rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="min-w-0 flex-1 truncate">{task.title}</span>
                    </button>
                  );
                })}

                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpandedDayIso(day.iso)}
                    className="rounded-md px-1 py-0.5 text-left text-[11px] font-bold text-info hover:underline"
                  >
                    {t('tasks.calendar.moreCount', { count: hiddenCount })}
                  </button>
                )}

                {expanded && day.tasks.length > MAX_PILLS_PER_DAY && (
                  <button
                    type="button"
                    onClick={() => setExpandedDayIso(null)}
                    className="rounded-md px-1 py-0.5 text-left text-[11px] font-bold text-muted hover:underline"
                  >
                    {t('tasks.calendar.showLess')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!windowHasTasks && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-panel/75 px-3 py-2 text-xs text-muted">
          <span>
            {nearestDue
              ? t('tasks.calendar.emptyWindow')
              : t(showCompleted ? 'tasks.calendar.noDatedTasks' : 'tasks.calendar.noDatedOpenTasks')}
          </span>
          {nearestDue && (
            <button
              type="button"
              onClick={() => setStartIso(addDaysLocal(nearestDue, -2))}
              className="inline-flex items-center gap-1 rounded-lg bg-app px-2.5 py-1 text-[11.5px] font-bold text-ink shadow-sm ring-1 ring-line-2 transition-colors hover:bg-lime-soft hover:text-lime-ink"
            >
              <Icon name="arrow_forward" size={13} />
              {t('tasks.calendar.jumpNext', { date: date(nearestDue, SHORT_DATE) })}
            </button>
          )}
        </div>
      )}
      <label className="mt-2 inline-flex min-h-8 items-center gap-2 text-xs text-muted [@media(pointer:coarse)]:min-h-11">
        <input
          type="checkbox"
          checked={showCompleted}
          onChange={(event) => setShowCompleted(event.target.checked)}
          className="size-4 accent-(--color-checkbox-accent)"
        />
        {t('tasks.calendar.showCompleted')}
      </label>
    </div>
  );
}
