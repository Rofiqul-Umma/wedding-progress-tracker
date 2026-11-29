import { useTranslation } from 'react-i18next';
import { OverviewCards } from '@presentation/components/dashboard/OverviewCards';
import { TaskDetail } from '@presentation/components/dashboard/TaskDetail';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Button } from '@presentation/components/ui/Button';
import { EmptyRow } from '@presentation/components/ui/EmptyState';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav, useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useFormat } from '@presentation/hooks/useFormat';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { useForms } from '@presentation/hooks/useForms';
import { categoryColor } from '@domain/value-objects/status';
import { itemIcon } from '@domain/value-objects/icons';
import { daysUntil } from '@domain/services/schedule';
import { cn } from '@presentation/lib/cn';
import type { Task } from '@domain/entities/types';

const SHORT_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function DashboardPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { go, selectedTaskId, selectTask } = useNav();
  const { openForm, openPreview } = useUi();
  const { taskForm } = useForms();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();
  const visible = state.tasks.filter((task) =>
    matches(`${task.title} ${task.cat || ''} ${catLabel(task.cat)}`),
  );
  const upcoming = visible
    .filter((task) => !task.done)
    .sort((first, second) => (first.due || '9999').localeCompare(second.due || '9999'));
  const completed = visible.filter((task) => task.done);
  const selectedTask = visible.find((task) => task.id === selectedTaskId) ?? upcoming[0] ?? completed[0];

  const activateTask = (id: string) => {
    selectTask(id);
    if (window.matchMedia?.('(width < 1041px)').matches) {
      openPreview({ kind: 'task', id });
    }
  };

  const taskList = (items: Task[], emptyMessage: string) => (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-app">
      {items.length ? items.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          selected={selectedTask?.id === task.id}
          onSelect={() => activateTask(task.id)}
        />
      )) : <EmptyRow>{emptyMessage}</EmptyRow>}
    </div>
  );

  return (
    <div className="mx-auto max-w-[90rem]">
      <OverviewCards />

      {state.tasks.length > 0 && visible.length === 0 ? (
        <div className="mt-5 rounded-xl border border-line bg-app">
          <EmptyRow>{t('tasks.noFilter')}</EmptyRow>
        </div>
      ) : (
        <div className={cn(
          'mt-5 grid gap-3.5',
          selectedTask && 'min-[1041px]:grid-cols-[minmax(0,1fr)_minmax(14rem,26%)]',
        )}>
          <div className="grid min-w-0 content-start gap-5">
            <section aria-labelledby="dashboard-next-title">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 id="dashboard-next-title" className="text-xl font-extrabold tracking-tight">
                  {t('dash.nextUp')}
                </h2>
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-11 shrink-0 text-lime-ink"
                  onClick={() => go('tasks')}
                >
                  {t('dash.viewTasks')}
                </Button>
              </div>
              {taskList(upcoming, t('dash.emptyProgress'))}
            </section>

            <section aria-labelledby="dashboard-completed-title">
              <h2 id="dashboard-completed-title" className="mb-2 text-xl font-extrabold tracking-tight">
                {t('dash.done')}
              </h2>
              {taskList(completed, t('dash.emptyDone'))}
            </section>
          </div>

          {selectedTask && (
            <aside
              aria-label={t('detail.title')}
              className="sticky top-0 hidden max-h-[calc(100dvh-7rem-var(--sa-top))] min-w-0 self-start overflow-auto rounded-xl border border-line border-t-lime-2 bg-app p-4 min-[1041px]:block"
            >
              <TaskDetail task={selectedTask} onEdit={(task) => openForm(taskForm(task))} />
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

interface TaskRowProps {
  task: Task;
  selected: boolean;
  onSelect: () => void;
}

function TaskRow({ task, selected, onSelect }: TaskRowProps) {
  const { t } = useTranslation();
  const { date } = useFormat();
  const catLabel = useCategoryLabel();
  const due = date(task.due, SHORT_DATE);
  const daysLeft = task.done ? null : daysUntil(task.due);
  const status = daysLeft === null || daysLeft > 14
    ? null
    : daysLeft < 0
      ? { label: t('tasks.stripOverdue'), tone: 'bg-bad-soft' }
      : { label: t(daysLeft === 0 ? 'dash.dueToday' : 'dash.dueSoon'), tone: 'bg-warn-soft' };

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex min-h-16 w-full items-center gap-2.5 border-s-[3px] px-3 py-2.5 text-start transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-lime-ink max-[560px]:gap-2 max-[560px]:px-2.5',
        selected ? 'border-s-lime-2 bg-lime-soft/50' : 'border-s-transparent hover:bg-panel',
      )}
    >
      <Avatar color={categoryColor(task.cat)} icon={itemIcon(task.icon, task.cat)} size={34} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold [overflow-wrap:anywhere]">{task.title}</span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {catLabel(task.cat) || t('dash.general')}
        </span>
      </span>
      <span className="flex max-w-[40%] shrink-0 flex-wrap items-center justify-end gap-1.5 text-end text-[11px] font-bold text-muted">
        {due ? <time dateTime={task.due}>{due}</time> : t('dash.noDate')}
        {status && (
          <span className={cn('rounded-full px-2 py-0.5 text-ink', status.tone)}>
            {status.label}
          </span>
        )}
      </span>
    </button>
  );
}
