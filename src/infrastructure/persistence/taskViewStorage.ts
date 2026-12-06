export type TaskView = 'list' | 'board' | 'timeline';

const TASK_VIEW_KEY = 'evermore.tasks.view';
const TASK_OVERVIEW_KEY = 'evermore.tasksOverview.v1';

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

export function loadTaskOverviewExpanded(): boolean {
  try {
    return localStorage.getItem(TASK_OVERVIEW_KEY) !== 'collapsed';
  } catch {
    return true;
  }
}

export function saveTaskOverviewExpanded(expanded: boolean): void {
  try {
    localStorage.setItem(TASK_OVERVIEW_KEY, expanded ? 'expanded' : 'collapsed');
  } catch {
    // Safe fallback when storage is unavailable.
  }
}
