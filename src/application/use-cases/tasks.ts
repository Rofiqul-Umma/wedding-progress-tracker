import type { PlanState, Task } from '@domain/entities/types';
import { toggleNoteChecklistLine } from '@domain/services/noteFormat';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { addTo, insertInto, removeFrom, updateIn } from './_collection';
import { uid } from './id';

/** Editable task fields. Completion and stage are managed separately. */
export type NewTaskInput = Omit<Task, 'id' | 'done' | 'inProgress' | 'created'>;

function withTaskStage(task: Task, stage: TaskStage): Task {
  const updated: Task = { ...task, done: stage === 'done' };
  if (stage === 'inProgress') updated.inProgress = true;
  else delete updated.inProgress;
  return updated;
}

export function addTask(
  state: PlanState,
  data: NewTaskInput,
  created: string,
  stage: TaskStage = 'todo',
): PlanState {
  const task = withTaskStage({ ...data, id: uid(), done: false, created }, stage);
  return { ...state, tasks: addTo(state.tasks, task) };
}

export function updateTask(
  state: PlanState,
  id: string,
  patch: Partial<NewTaskInput>,
): PlanState {
  return { ...state, tasks: updateIn<Task>(state.tasks, id, patch) };
}

export interface TaskRemoval {
  state: PlanState;
  removed: Task | null;
  index: number;
}

export function deleteTask(state: PlanState, id: string): TaskRemoval {
  const r = removeFrom(state.tasks, id);
  return { state: { ...state, tasks: r.list }, removed: r.removed, index: r.index };
}

export function insertTask(state: PlanState, task: Task, index: number): PlanState {
  return { ...state, tasks: insertInto(state.tasks, task, index) };
}

export function setTaskStage(state: PlanState, id: string, stage: TaskStage): PlanState {
  const index = state.tasks.findIndex((task) => task.id === id);
  const task = state.tasks[index];
  if (!task || taskStage(task) === stage) return state;

  const tasks = [...state.tasks];
  tasks[index] = withTaskStage(task, stage);
  return { ...state, tasks };
}

export function toggleTaskDone(state: PlanState, id: string): PlanState {
  const task = state.tasks.find((item) => item.id === id);
  return task ? setTaskStage(state, id, task.done ? 'todo' : 'done') : state;
}

/** Toggle a `- [ ]` / `- [x]` checklist line inside a task description. */
export function toggleTaskChecklistItem(
  state: PlanState,
  id: string,
  lineIndex: number,
): PlanState {
  const index = state.tasks.findIndex((task) => task.id === id);
  const task = state.tasks[index];
  if (!task || !task.description) return state;

  const updatedDescription = toggleNoteChecklistLine(task.description, lineIndex);
  if (updatedDescription === task.description) return state;

  const tasks = [...state.tasks];
  tasks[index] = { ...task, description: updatedDescription };
  return { ...state, tasks };
}
