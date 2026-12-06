import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { EmptyState, EmptyRow } from '@presentation/components/ui/EmptyState';
import { Select } from '@presentation/components/ui/Select';
import { Card } from '@presentation/components/ui/Card';
import { Check } from '@presentation/components/ui/Check';
import { Row } from '@presentation/components/ui/Row';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Icon } from '@presentation/components/ui/Icon';
import { TaskBoard } from '@presentation/components/tasks/TaskBoard';
import { TaskActions } from '@presentation/components/tasks/TaskActions';
import { TaskDue } from '@presentation/components/tasks/TaskDue';
import { TaskStatusControl } from '@presentation/components/tasks/TaskStatusControl';
import { usePlan } from '@presentation/state/PlanStore';
import { useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import {
  useCategoryLabel,
  useCategoryFilterOptions,
} from '@presentation/hooks/useCategoryLabel';
import { tasksDone, openTasks } from '@domain/services/progress';
import { daysUntil } from '@domain/services/schedule';
import { categoryColor } from '@domain/value-objects/status';
import { TASK_STAGES, taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { itemIcon } from '@domain/value-objects/icons';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { cn, tint } from '@presentation/lib/cn';
import { loadTaskView, saveTaskView, type TaskView } from '@infrastructure/persistence/taskViewStorage';
import type { Task } from '@domain/entities/types';

type TaskFilter = 'all' | 'open' | TaskStage;

const TASK_VIEWS = ['list', 'board'] as const;

function matchesStatus(stage: TaskStage, filter: TaskFilter): boolean {
  return filter === 'all' || (filter === 'open' ? stage !== 'done' : stage === filter);
}

export function TasksPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openForm, openPreview } = useUi();
  const { taskForm } = useForms();
  const { toggleTask, moveTask, deleteTask } = usePlanActions();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [view, setView] = useState(loadTaskView);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const statusFilter = useRef<HTMLSelectElement>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const categoryOptions = useCategoryFilterOptions(
    'task',
    state.tasks.map((task) => task.cat),
  );

  const openCount = openTasks(state.tasks);
  const doneCount = tasksDone(state.tasks);
  const overdue = state.tasks.filter(
    (task) => !task.done && task.due && (daysUntil(task.due) ?? 0) < 0,
  ).length;

  const statusOptions = [
    { value: 'all', label: t('tasks.allStatuses') },
    { value: 'open', label: t('tasks.stripOpen') },
    ...TASK_STAGES.map((stage) => ({ value: stage, label: t(`tasks.stage.${stage}`) })),
  ];

  // Both views search task text and translated category names alongside stored names.
  const visible = state.tasks
    .filter((task) => matchesStatus(taskStage(task), filter))
    .filter((task) => categoryFilter === 'all' || (task.cat?.trim() || '') === categoryFilter)
    .filter((task) => matches(`${task.title} ${stripNoteFormatting(task.description ?? '')} ${task.description ?? ''} ${task.cat || ''} ${catLabel(task.cat)}`));
  const boardStages = TASK_STAGES.filter((stage) => matchesStatus(stage, filter));
  const listTasks = view === 'list' ? [...visible].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (a.due || '9999').localeCompare(b.due || '9999');
  }) : [];

  function changeView(nextView: TaskView) {
    setView(nextView);
    saveTaskView(nextView);
  }

  function openTask(id: string) {
    openPreview({ kind: 'task', id });
  }

  function addToStage(stage: TaskStage) {
    openForm(taskForm(undefined, stage));
  }

  function editTask(task: Task) {
    openForm(taskForm(task));
  }

  function toggleInList(task: Task) {
    toggleTask(task.id);
    if (!matchesStatus(task.done ? 'todo' : 'done', filter)) statusFilter.current?.focus();
  }

  function moveInList(id: string, stage: TaskStage) {
    if (moveTask(id, stage) && !matchesStatus(stage, filter)) statusFilter.current?.focus();
  }

  function moveInBoard(id: string, stage: TaskStage) {
    const moved = moveTask(id, stage);
    if (moved && !matchesStatus(stage, filter)) statusFilter.current?.focus();
    return moved;
  }

  return (
    <>
      <StatStrip
        items={[
          { label: t('tasks.stripOpen'), value: openCount },
          { label: t('tasks.stripCompleted'), value: doneCount },
          { label: t('tasks.stripTotal'), value: state.tasks.length },
          { label: t('tasks.stripOverdue'), value: overdue },
        ]}
      />

      <div className="my-[18px] mb-3 flex flex-wrap items-center justify-between gap-2.5 max-[560px]:my-2.5">
        <div role="group" aria-label={t('tasks.view.label')} className="inline-flex shrink-0 gap-1 rounded-xl bg-panel p-1">
          {TASK_VIEWS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => changeView(option)}
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-[9px] px-2.5 py-1 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                view === option ? 'bg-app text-ink shadow-sm' : 'text-muted hover:text-ink',
              )}
            >
              <Icon name={option === 'list' ? 'format_list_bulleted' : 'dashboard_customize'} size={16} />
              {t(`tasks.view.${option}`)}
            </button>
          ))}
        </div>
        {!!state.tasks.length && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-[560px]:w-full">
            <Select
              id="taskCategoryFilter"
              variant="compact"
              value={categoryFilter}
              aria-label={t('common.filterCategoryAria')}
              options={categoryOptions}
              containerClassName="min-w-0 max-w-full max-[560px]:flex-1"
              onChange={(e) => setCategoryFilter(e.target.value)}
            />
            <Select
              ref={statusFilter}
              variant="compact"
              value={filter}
              aria-label={t('tasks.filterStatusAria')}
              options={statusOptions}
              containerClassName="min-w-0 max-w-full max-[560px]:flex-1"
              onChange={(event) => setFilter(event.target.value as TaskFilter)}
            />
          </div>
        )}
      </div>

      {!state.tasks.length ? (
        <EmptyState
          icon="checklist"
          title={t('tasks.emptyTitle')}
          text={t('tasks.emptyText')}
          actionLabel={t('topbar.addTask')}
          onAction={() => openForm(taskForm())}
        />
      ) : view === 'board' ? (
        <TaskBoard
          tasks={visible}
          stages={boardStages}
          showNoMatches={visible.length === 0}
          onAdd={addToStage}
          onEdit={editTask}
          onDelete={deleteTask}
          onMove={moveInBoard}
          onOpen={openTask}
        />
      ) : listTasks.length ? (
        <Card className="task-list">
          <div className="task-list-grid">
            {listTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onToggle={() => toggleInList(task)}
                onOpen={() => openTask(task.id)}
                onMove={(stage) => moveInList(task.id, stage)}
                onEdit={() => editTask(task)}
                onDelete={() => deleteTask(task.id)}
              />
            ))}
          </div>
        </Card>
      ) : (
        <EmptyRow>{t('tasks.noFilter')}</EmptyRow>
      )}
    </>
  );
}

interface TaskRowProps {
  task: Task;
  onToggle: () => void;
  onOpen: () => void;
  onMove: (stage: TaskStage) => void;
  onEdit: () => void;
  onDelete: () => void;
}

function TaskRow({ task, onToggle, onOpen, onMove, onEdit, onDelete }: TaskRowProps) {
  const { t } = useTranslation();
  const catLabel = useCategoryLabel();
  const color = categoryColor(task.cat);
  const descriptionSnippet = task.description ? stripNoteFormatting(task.description).trim() : '';

  return (
    <Row className="task-list-row" onActivate={onOpen} activateLabel={t('preview.viewAria', { name: task.title })}>
      <Check
        checked={task.done}
        onChange={onToggle}
        label={`${task.done ? t('tasks.markTodo') : t('tasks.markComplete')}: ${task.title}`}
      />
      <Avatar color={color} icon={itemIcon(task.icon, task.cat)} />
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'line-clamp-2 text-[14.5px] font-bold wrap-anywhere',
            task.done && 'text-faint line-through',
          )}
        >
          {task.title}
        </div>
        {descriptionSnippet && (
          <p
            className={cn(
              'mt-0.5 line-clamp-2 text-[13px] leading-snug wrap-anywhere',
              task.done ? 'text-faint' : 'text-muted',
            )}
          >
            {descriptionSnippet}
          </p>
        )}
        <div className={cn('flex items-center', descriptionSnippet ? 'mt-1.5' : 'mt-1')}>
          <span
            className={cn(
              'inline-flex max-w-full items-center rounded-[5px] px-[7px] py-[2px] text-[11px] font-bold leading-[1.35]',
              task.done && 'opacity-70',
            )}
            style={{ backgroundColor: tint(color), color }}
          >
            <span className="truncate">{catLabel(task.cat) || t('tasks.task')}</span>
          </span>
        </div>
      </div>
      <div className="task-list-controls">
        <TaskDue task={task} />
        <TaskStatusControl stage={taskStage(task)} taskName={task.title} showStage onMove={onMove} />
        <TaskActions task={task} variant="list" onEdit={onEdit} onDelete={onDelete} />
      </div>
    </Row>
  );
}
