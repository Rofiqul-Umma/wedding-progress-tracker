import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { TaskOverviewBento } from '@presentation/components/tasks/TaskOverviewBento';
import { TaskTimelineView } from '@presentation/components/tasks/TaskTimelineView';
import { TaskChecklistBar } from '@presentation/components/tasks/TaskChecklistBar';
import { TaskDetailDrawer } from '@presentation/components/tasks/TaskDetailDrawer';
import { usePlan } from '@presentation/state/PlanStore';
import { useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import {
  useCategoryLabel,
  useCategoryFilterOptions,
} from '@presentation/hooks/useCategoryLabel';
import { categoryColor } from '@domain/value-objects/status';
import { TASK_STAGES, taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { itemIcon } from '@domain/value-objects/icons';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { cn, tint } from '@presentation/lib/cn';
import {
  matchesTaskFilter,
  sortTasks,
  type TaskFilter,
  type TaskSort,
} from '@presentation/lib/taskUtils';
import {
  loadTaskOverviewExpanded,
  loadTaskView,
  saveTaskOverviewExpanded,
  saveTaskView,
  type TaskView,
} from '@infrastructure/persistence/taskViewStorage';
import type { Task } from '@domain/entities/types';

const TASK_VIEWS = ['list', 'board', 'timeline'] as const;

const VIEW_ICON: Record<TaskView, string> = {
  list: 'format_list_bulleted',
  board: 'dashboard_customize',
  timeline: 'timeline',
};

const DESKTOP_DRAWER_QUERY = '(min-width: 1040px)';

function useDesktopDrawer(): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(DESKTOP_DRAWER_QUERY).matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(DESKTOP_DRAWER_QUERY);
    setMatches(mql.matches);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return matches;
}

export function TasksPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openForm, openPreview } = useUi();
  const { taskForm } = useForms();
  const { toggleTask, moveTask, deleteTask } = usePlanActions();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [view, setView] = useState<TaskView>(loadTaskView);
  const [overviewExpanded, setOverviewExpanded] = useState<boolean>(
    loadTaskOverviewExpanded,
  );
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sortBy, setSortBy] = useState<TaskSort>('due');
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const isDesktopDrawer = useDesktopDrawer();
  const statusFilter = useRef<HTMLSelectElement>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const categoryOptions = useCategoryFilterOptions(
    'task',
    state.tasks.map((task) => task.cat),
  );

  const statusOptions = [
    { value: 'all', label: t('tasks.allStatuses') },
    { value: 'open', label: t('tasks.stripOpen') },
    { value: 'overdue', label: t('tasks.filterOverdue') },
    ...TASK_STAGES.map((stage) => ({
      value: stage,
      label: t(`tasks.stage.${stage}`),
    })),
  ];

  const sortOptions = [
    { value: 'due', label: t('tasks.sortDue') },
    { value: 'stage', label: t('tasks.sortStage') },
    { value: 'title', label: t('tasks.sortTitle') },
  ];

  // Both views search task text and translated category names alongside stored names.
  const visible = useMemo(() => {
    const filtered = state.tasks
      .filter((task) => matchesTaskFilter(task, filter))
      .filter(
        (task) =>
          categoryFilter === 'all' ||
          (task.cat?.trim() || '') === categoryFilter,
      )
      .filter((task) =>
        matches(
          `${task.title} ${stripNoteFormatting(task.description ?? '')} ${task.description ?? ''} ${task.cat || ''} ${catLabel(task.cat)}`,
        ),
      );
    return sortTasks(filtered, sortBy, view === 'list');
  }, [state.tasks, filter, categoryFilter, matches, catLabel, sortBy, view]);

  const boardStages: readonly TaskStage[] = useMemo(() => {
    if (filter === 'overdue') return ['todo', 'inProgress'];
    if (filter === 'all') return TASK_STAGES;
    if (filter === 'open') return ['todo', 'inProgress'];
    return TASK_STAGES.filter((stage) => stage === filter);
  }, [filter]);

  const activeDrawerTask =
    view === 'list' && isDesktopDrawer && drawerTaskId
      ? (visible.find((task) => task.id === drawerTaskId) ?? null)
      : null;

  function changeView(nextView: TaskView) {
    setView(nextView);
    saveTaskView(nextView);
    if (nextView !== 'list') setDrawerTaskId(null);
  }

  function toggleOverview() {
    setOverviewExpanded((prev) => {
      const next = !prev;
      saveTaskOverviewExpanded(next);
      return next;
    });
  }

  function openTask(id: string) {
    if (view === 'list' && isDesktopDrawer) {
      setDrawerTaskId(id);
      return;
    }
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
    if (filter === 'open' && !task.done) statusFilter.current?.focus();
    else if (filter === 'done' && task.done) statusFilter.current?.focus();
    else if (filter === 'todo' && !task.done) statusFilter.current?.focus();
    else if (filter === 'overdue' && !task.done) statusFilter.current?.focus();
  }

  function moveInList(id: string, stage: TaskStage) {
    const moved = moveTask(id, stage);
    if (
      moved &&
      filter !== 'all' &&
      !((filter === 'open' || filter === 'overdue') && stage !== 'done') &&
      filter !== stage
    ) {
      statusFilter.current?.focus();
    }
  }

  function moveInBoard(id: string, stage: TaskStage) {
    const moved = moveTask(id, stage);
    if (
      moved &&
      filter !== 'all' &&
      !((filter === 'open' || filter === 'overdue') && stage !== 'done') &&
      filter !== stage
    ) {
      statusFilter.current?.focus();
    }
    return moved;
  }

  const hasActiveFilter = filter !== 'all' || categoryFilter !== 'all';

  if (!state.tasks.length) {
    return (
      <EmptyState
        icon="checklist"
        title={t('tasks.emptyTitle')}
        text={t('tasks.emptyText')}
        actionLabel={t('topbar.addTask')}
        onAction={() => openForm(taskForm())}
      />
    );
  }

  return (
    <>
      <TaskOverviewBento
        tasks={state.tasks}
        activeFilter={filter}
        expanded={overviewExpanded}
        onToggleExpanded={toggleOverview}
        onSelectFilter={(next) => setFilter(next)}
        onOpenTask={(id) => openPreview({ kind: 'task', id })}
      />

      <div className="my-4 mb-3 flex flex-wrap items-center justify-between gap-2.5 max-[560px]:my-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[16px] font-bold tracking-tight text-ink">
            {t('tasks.allTasks')}
          </h2>
          <div
            role="group"
            aria-label={t('tasks.view.label')}
            className="inline-flex shrink-0 gap-1 rounded-xl bg-panel p-1"
          >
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
                <Icon name={VIEW_ICON[option]} size={16} />
                {t(`tasks.view.${option}`)}
              </button>
            ))}
          </div>
        </div>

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
          <Select
            variant="compact"
            value={sortBy}
            aria-label={t('tasks.sortAria')}
            options={sortOptions}
            containerClassName="min-w-0 max-w-full max-[560px]:flex-1"
            onChange={(event) => setSortBy(event.target.value as TaskSort)}
          />
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setCategoryFilter('all');
              }}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-line-2 bg-app px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:bg-panel hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Icon name="close" size={14} />
              {t('tasks.clearFilters')}
            </button>
          )}
        </div>
      </div>

      {view === 'board' ? (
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
      ) : view === 'timeline' ? (
        <TaskTimelineView
          tasks={visible}
          onToggle={toggleInList}
          onOpen={openTask}
          onMove={moveInList}
          onEdit={editTask}
          onDelete={deleteTask}
        />
      ) : visible.length ? (
        <div
          className="task-list-workspace"
          data-has-drawer={Boolean(activeDrawerTask) || undefined}
        >
          <Card className="task-list">
            <div className="task-list-grid">
              {visible.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  selected={activeDrawerTask?.id === task.id}
                  onToggle={() => toggleInList(task)}
                  onOpen={() => openTask(task.id)}
                  onMove={(stage) => moveInList(task.id, stage)}
                  onEdit={() => editTask(task)}
                  onDelete={() => deleteTask(task.id)}
                />
              ))}
            </div>
          </Card>

          {activeDrawerTask && (
            <TaskDetailDrawer
              task={activeDrawerTask}
              onClose={() => setDrawerTaskId(null)}
              onMove={(stage) => moveInList(activeDrawerTask.id, stage)}
              onEdit={() => editTask(activeDrawerTask)}
              onDelete={() => deleteTask(activeDrawerTask.id)}
            />
          )}
        </div>
      ) : (
        <EmptyRow>{t('tasks.noFilter')}</EmptyRow>
      )}
    </>
  );
}

interface TaskRowProps {
  task: Task;
  selected?: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onMove: (stage: TaskStage) => void;
  onEdit: () => void;
  onDelete: () => void;
}

function TaskRow({
  task,
  selected = false,
  onToggle,
  onOpen,
  onMove,
  onEdit,
  onDelete,
}: TaskRowProps) {
  const { t } = useTranslation();
  const catLabel = useCategoryLabel();
  const color = categoryColor(task.cat);
  const descriptionSnippet = task.description
    ? stripNoteFormatting(task.description).trim()
    : '';

  return (
    <Row
      className={cn(
        'task-list-row',
        selected && 'bg-panel/80 ring-1 ring-inset ring-line-2',
      )}
      onActivate={onOpen}
      activateLabel={t('preview.viewAria', { name: task.title })}
    >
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
        <div
          className={cn(
            'flex flex-wrap items-center gap-1.5',
            descriptionSnippet ? 'mt-1.5' : 'mt-1',
          )}
        >
          <span
            className={cn(
              'inline-flex max-w-full items-center rounded-[5px] px-[7px] py-[2px] text-[11px] font-bold leading-[1.35]',
              task.done && 'opacity-70',
            )}
            style={{ backgroundColor: tint(color), color }}
          >
            <span className="truncate">
              {catLabel(task.cat) || t('tasks.task')}
            </span>
          </span>
          <TaskChecklistBar description={task.description} compact />
        </div>
      </div>
      <div className="task-list-controls">
        <TaskDue task={task} />
        <TaskStatusControl
          stage={taskStage(task)}
          taskName={task.title}
          showStage
          onMove={onMove}
        />
        <TaskActions
          task={task}
          variant="list"
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </Row>
  );
}
