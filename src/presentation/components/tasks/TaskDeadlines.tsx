import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { buildTaskCalendarWindow } from '@domain/services/schedule';
import { Icon } from '@presentation/components/ui/Icon';
import { useFormat } from '@presentation/hooks/useFormat';
import { TaskCalendarStrip } from './TaskCalendarStrip';

const SHORT_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
const DEADLINE_PREVIEW_LIMIT = 3;

interface TaskDeadlinesProps {
  tasks: readonly Task[];
  todayIso: string;
  onOpenTask: (id: string) => void;
}

export function TaskDeadlines({ tasks, todayIso, onOpenTask }: TaskDeadlinesProps) {
  const { t } = useTranslation();
  const { date } = useFormat();
  const [calendarState, setCalendarState] = useState<'unopened' | 'open' | 'closed'>('unopened');
  const calendarOpen = calendarState === 'open';
  const calendarId = useId();
  const upcoming = useMemo(
    () => buildTaskCalendarWindow(tasks.filter((task) => !task.done), todayIso, 15)
      .flatMap((day) => day.tasks.map((task) => ({ task, iso: day.iso }))),
    [tasks, todayIso],
  );

  return (
    <section className="border-t border-line px-2.5 py-2.5 sm:px-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-lime-soft text-lime-ink">
            <Icon name="event_note" size={16} />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink">{t('tasks.overview.nextDeadlines')}</h3>
            <p className="text-xs text-muted">
              {upcoming.length
                ? t('tasks.overview.dueSoonCount', { count: upcoming.length })
                : t('tasks.overview.noUpcomingDeadlines')}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-expanded={calendarOpen}
          aria-controls={calendarId}
          onClick={() => setCalendarState((state) => state === 'open' ? 'closed' : 'open')}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line-2 px-2.5 text-xs font-semibold text-ink hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [@media(pointer:coarse)]:min-h-11"
        >
          {t(calendarOpen ? 'tasks.calendar.hide' : 'tasks.calendar.show')}
          <Icon name={calendarOpen ? 'expand_less' : 'expand_more'} size={16} />
        </button>
      </div>
      {!calendarOpen && upcoming.length > 0 && (
        <ul className="mt-2 grid gap-1.5 min-[640px]:grid-cols-3">
          {upcoming.slice(0, DEADLINE_PREVIEW_LIMIT).map(({ task, iso }) => (
            <li key={task.id} className="min-w-0">
              <button
                type="button"
                aria-label={t('tasks.overview.openDueAria', { name: task.title })}
                onClick={() => onOpenTask(task.id)}
                className="flex w-full items-center justify-between gap-1.5 rounded-lg bg-panel px-2 py-1.5 text-left hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <span className="min-w-0 truncate text-xs font-semibold text-ink">{task.title}</span>
                <time dateTime={iso} className="shrink-0 text-[11px] text-muted">
                  {iso === todayIso ? t('tasks.today') : date(iso, SHORT_DATE)}
                </time>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div id={calendarId} hidden={!calendarOpen}>
        {calendarState !== 'unopened' && <TaskCalendarStrip tasks={tasks} onOpenTask={onOpenTask} />}
      </div>
    </section>
  );
}
