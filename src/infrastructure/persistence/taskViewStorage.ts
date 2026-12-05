export type TaskView = 'list' | 'board';

const TASK_VIEW_KEY = 'evermore.tasks.view';

export function loadTaskView(): TaskView {
  try {
    return localStorage.getItem(TASK_VIEW_KEY) === 'board' ? 'board' : 'list';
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
