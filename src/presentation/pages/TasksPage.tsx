import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, EmptyRow } from '@presentation/components/ui/EmptyState';
import { Select } from '@presentation/components/ui/Select';
import { Card } from '@presentation/components/ui/Card';
import { Icon } from '@presentation/components/ui/Icon';
import { TaskBoard } from '@presentation/components/tasks/TaskBoard';
import { TaskOverview } from '@presentation/components/tasks/TaskOverview';
import { TaskRow } from '@presentation/components/tasks/TaskRow';
import { TaskTimelineView } from '@presentation/components/tasks/TaskTimelineView';
import { TaskDetailDrawer } from '@presentation/components/tasks/TaskDetailDrawer';
import { TaskFilterControls } from '@presentation/components/tasks/TaskFilterControls';
import { usePlan } from '@presentation/state/PlanStore';
import { useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import {
  useCategoryLabel,
  useCategoryFilterOptions,
} from '@presentation/hooks/useCategoryLabel';
import { TASK_STAGES, type TaskStage } from '@domain/value-objects/taskStage';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { cn } from '@presentation/lib/cn';
import {
  DEFAULT_TASK_FILTERS,
  matchesTaskFilter,
  sortTasks,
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

const COMPACT_WORKSPACE_WIDTH = 544;
const SPLIT_TASK_WORKSPACE_WIDTH = 960;

export function TasksPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openForm, openPreview } = useUi();
  const { taskForm } = useForms();
  const { toggleTask, moveTask, deleteTask } = usePlanActions();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [view, setView] = useState<TaskView>(loadTaskView);
  const [overview, setOverview] = useState(() => ({
    wide: loadTaskOverviewExpanded(),
    compact: loadTaskOverviewExpanded(true),
  }));
  const [filters, setFilters] = useState(DEFAULT_TASK_FILTERS);
  const { status: filter, sort: sortBy, category: categoryFilter } = filters;
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const [workspaceWidth, setWorkspaceWidth] = useState(0);
  const compact = workspaceWidth > 0 && workspaceWidth <= COMPACT_WORKSPACE_WIDTH;
  const desktop = workspaceWidth > COMPACT_WORKSPACE_WIDTH;
  const splitDrawer = workspaceWidth >= SPLIT_TASK_WORKSPACE_WIDTH;
  const workspaceRef = useRef<HTMLDivElement>(null);
  const statusFilterRef = useRef<HTMLSelectElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const hasTasks = state.tasks.length > 0;
  const categoryOptions = useCategoryFilterOptions(
    'task',
    state.tasks.map((task) => task.cat),
  );

  // The shell's gutters and safe-area insets are already outside this box.
  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const measure = () => setWorkspaceWidth(workspace.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, [hasTasks]);

  const viewOptions = TASK_VIEWS.map((option) => ({
    value: option,
    label: t(`tasks.view.${option}`),
  }));

  // All views search task text and translated category names alongside stored names.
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

  const showDrawer = view === 'list' && desktop;
  const activeDrawerTask =
    showDrawer && drawerTaskId
      ? (visible.find((task) => task.id === drawerTaskId) ?? null)
      : null;

  useEffect(() => {
    if (!drawerTaskId || activeDrawerTask) return;
    setDrawerTaskId(null);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        (compact ? filterButtonRef.current : statusFilterRef.current)?.focus();
      }
    });
  }, [drawerTaskId, activeDrawerTask, compact]);

  function changeView(nextView: TaskView) {
    setView(nextView);
    saveTaskView(nextView);
    if (nextView !== 'list') setDrawerTaskId(null);
  }

  function toggleOverview() {
    const layout = compact ? 'compact' : 'wide';
    const expanded = !overview[layout];
    setOverview({ ...overview, [layout]: expanded });
    saveTaskOverviewExpanded(expanded, compact);
  }

  function openTask(id: string) {
    if (showDrawer) {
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

  function focusFilterControls() {
    (compact ? filterButtonRef.current : statusFilterRef.current)?.focus();
  }

  function closeDrawer() {
    const id = drawerTaskId;
    setDrawerTaskId(null);
    requestAnimationFrame(() => {
      const trigger = document.getElementById(`task-row-${id}`);
      if (trigger instanceof HTMLButtonElement) trigger.focus({ preventScroll: true });
      else focusFilterControls();
    });
  }

  function toggleInList(task: Task) {
    toggleTask(task.id);
    if (!matchesTaskFilter({ ...task, done: !task.done, inProgress: undefined }, filter)) {
      focusFilterControls();
    }
  }

  function moveInView(id: string, stage: TaskStage) {
    const moved = moveTask(id, stage);
    if (
      moved &&
      filter !== 'all' &&
      !((filter === 'open' || filter === 'overdue') && stage !== 'done') &&
      filter !== stage
    ) {
      focusFilterControls();
    }
    return moved;
  }

  if (!hasTasks) {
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
    <div ref={workspaceRef} className="tasks-workspace">
      <TaskOverview
        tasks={state.tasks}
        activeFilter={filter}
        compact={compact}
        expanded={compact ? overview.compact : overview.wide}
        onToggleExpanded={toggleOverview}
        onSelectFilter={(status) => setFilters((current) => ({ ...current, status }))}
        onOpenTask={(id) => openPreview({ kind: 'task', id })}
      />

      <div className={compact ? 'my-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2' : 'task-toolbar'}>
        {compact ? (
          <Select
            variant="compact"
            aria-label={t('tasks.view.label')}
            value={view}
            options={viewOptions}
            className="min-h-11"
            containerClassName="min-w-0"
            onChange={(event) => changeView(event.target.value as TaskView)}
          />
        ) : (
          <div className="task-toolbar-heading">
            <h2 className={desktop ? 'sr-only' : 'text-[16px] font-bold tracking-tight text-ink'}>
              {t('tasks.allTasks')}
            </h2>
            <div
              role="group"
              aria-label={t('tasks.view.label')}
              className="inline-flex gap-1 rounded-xl bg-panel p-1"
            >
              {viewOptions.map(({ value: option, label }) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => changeView(option)}
                  className={cn(
                    'inline-flex min-h-8 min-w-0 items-center justify-center gap-1.5 rounded-[9px] px-2.5 py-1 text-[13px] font-semibold wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
                    view === option ? 'bg-app text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  <Icon name={VIEW_ICON[option]} size={16} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <TaskFilterControls
          compact={compact}
          categoryOptions={categoryOptions}
          values={filters}
          onChange={setFilters}
          statusRef={statusFilterRef}
          triggerRef={filterButtonRef}
        />
      </div>

      {view === 'board' ? (
        <TaskBoard
          tasks={visible}
          dense={desktop}
          stages={boardStages}
          showNoMatches={visible.length === 0}
          onAdd={addToStage}
          onEdit={editTask}
          onDelete={deleteTask}
          onMove={moveInView}
          onOpen={openTask}
        />
      ) : view === 'timeline' ? (
        <TaskTimelineView
          tasks={visible}
          compact={compact}
          dense={desktop}
          onToggle={toggleInList}
          onOpen={openTask}
          onMove={moveInView}
          onEdit={editTask}
          onDelete={deleteTask}
        />
      ) : visible.length ? (
        <div
          className="task-list-workspace"
          data-has-drawer={(splitDrawer && Boolean(activeDrawerTask)) || undefined}
        >
          <Card className={cn('task-list', desktop && 'task-list-dense')}>
            <div className={cn('task-list-grid', desktop && 'task-list-grid-dense')}>
              {desktop && (
                <div className="task-list-head bg-panel text-xs font-semibold text-muted">
                  <span className="col-start-2">{t('forms.task.title')}</span>
                  <span>{t('tasks.sortDue')}</span>
                  <span>{t('tasks.status')}</span>
                </div>
              )}
              {visible.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  compact={compact}
                  dense={desktop}
                  selected={activeDrawerTask?.id === task.id}
                  onToggle={() => toggleInList(task)}
                  onOpen={() => openTask(task.id)}
                  onMove={(stage) => moveInView(task.id, stage)}
                  onEdit={() => editTask(task)}
                  onDelete={() => deleteTask(task.id)}
                />
              ))}
            </div>
          </Card>

          {activeDrawerTask && (
            <TaskDetailDrawer
              task={activeDrawerTask}
              mode={splitDrawer ? 'split' : 'overlay'}
              onClose={closeDrawer}
              onMove={(stage) => moveInView(activeDrawerTask.id, stage)}
              onEdit={() => editTask(activeDrawerTask)}
              onDelete={() => {
                deleteTask(activeDrawerTask.id);
                closeDrawer();
              }}
            />
          )}
        </div>
      ) : (
        <EmptyRow>{t('tasks.noFilter')}</EmptyRow>
      )}
    </div>
  );
}
