import type { Task } from '@domain/entities/types';
import { daysUntil } from '@domain/services/schedule';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';

export type TaskFilter = 'all' | 'open' | 'overdue' | TaskStage;
export type TaskSort = 'due' | 'stage' | 'title';

export interface TaskFilterValues {
  status: TaskFilter;
  category: string;
  sort: TaskSort;
}

export const DEFAULT_TASK_FILTERS: TaskFilterValues = {
  status: 'all',
  category: 'all',
  sort: 'due',
};

export function matchesTaskFilter(task: Task, filter: TaskFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'open') return !task.done;
  if (filter === 'overdue') {
    return !task.done && Boolean(task.due) && (daysUntil(task.due) ?? 0) < 0;
  }
  return taskStage(task) === filter;
}

export function sortTasks(
  tasks: readonly Task[],
  sortBy: TaskSort,
  keepDoneLast: boolean,
): Task[] {
  const stageRank = (task: Task): number => {
    const stage = taskStage(task);
    return stage === 'inProgress' ? 0 : stage === 'todo' ? 1 : 2;
  };

  return [...tasks].sort((a, b) => {
    if (sortBy === 'title') {
      return (
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) ||
        (a.due || '9999').localeCompare(b.due || '9999') ||
        a.id.localeCompare(b.id, 'en')
      );
    }

    if (sortBy === 'stage') {
      const rankDiff = stageRank(a) - stageRank(b);
      if (rankDiff !== 0) return rankDiff;
      return (
        (a.due || '9999').localeCompare(b.due || '9999') ||
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) ||
        a.id.localeCompare(b.id, 'en')
      );
    }

    if (keepDoneLast && a.done !== b.done) return a.done ? 1 : -1;
    return (
      (a.due || '9999').localeCompare(b.due || '9999') ||
      a.id.localeCompare(b.id, 'en')
    );
  });
}
