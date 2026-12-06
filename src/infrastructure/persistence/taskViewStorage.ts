export type TaskView = 'list' | 'board' | 'timeline';

const TASK_VIEW_KEY = 'evermore.tasks.view';
const TASK_OVERVIEW_KEY = 'evermore.tasksOverview.v1';
const COMPACT_TASK_OVERVIEW_KEY = 'evermore.tasksOverview.compact.v1';

export function loadTaskView(): TaskView {
  try {
    const raw = localStorage.getItem(TASK_VIEW_KEY);
    if (raw === 'board' || raw === 'timeline') return raw;
    return 'list';
  } catch {
    return 'list';
  }
}

export function saveTaskView(view: TaskView): void {
  try {
    localStorage.setItem(TASK_VIEW_KEY, view);
  } catch {
    // The view stays usable when this device cannot store the preference.
  }
}

export function loadTaskOverviewExpanded(compact = false): boolean {
  try {
    const preference = localStorage.getItem(compact ? COMPACT_TASK_OVERVIEW_KEY : TASK_OVERVIEW_KEY);
    if (preference === 'expanded') return true;
    if (preference === 'collapsed') return false;
  } catch {
    // Use the layout's default when storage is unavailable.
  }
  return !compact;
}

export function saveTaskOverviewExpanded(expanded: boolean, compact = false): void {
  try {
    localStorage.setItem(
      compact ? COMPACT_TASK_OVERVIEW_KEY : TASK_OVERVIEW_KEY,
      expanded ? 'expanded' : 'collapsed',
    );
  } catch {
    // Safe fallback when storage is unavailable.
  }
}
