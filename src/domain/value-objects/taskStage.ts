import type { Task } from '@domain/entities/types';

export const TASK_STAGES = ['todo', 'inProgress', 'done'] as const;
export type TaskStage = (typeof TASK_STAGES)[number];

export function taskStage(task: Pick<Task, 'done' | 'inProgress'>): TaskStage {
  if (task.done) return 'done';
  return task.inProgress === true ? 'inProgress' : 'todo';
}
