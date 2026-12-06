import type { BudgetItem, Task, Wedding } from '@domain/entities/types';
import { taskStage } from '@domain/value-objects/taskStage';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Format a local Date into an ISO `YYYY-MM-DD` string without UTC day shift. */
export function toLocalISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse a strict `YYYY-MM-DD` string into local midnight, rejecting impossible calendar dates. */
export function parseISODateLocal(dateStr: string): Date | null {
  if (typeof dateStr !== 'string') return null;
  const match = ISO_DATE_RE.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

/** Add `deltaDays` (positive or negative) to a valid `YYYY-MM-DD` string using local calendar math. */
export function addDaysLocal(isoDate: string, deltaDays: number): string {
  const base = parseISODateLocal(isoDate);
  if (!base) return isoDate;
  const shifted = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return toLocalISODate(shifted);
}

/**
 * Whole days from today (local midnight) until an ISO `YYYY-MM-DD` date.
 * Negative = in the past, 0 = today, null = no date.
 *
 * `now` is injectable so the logic stays pure and testable.
 */
export function daysUntil(dateStr: string, now: Date = new Date()): number | null {
  const t = parseISODateLocal(dateStr);
  if (!t) return null;
  const n = new Date(now);
  if (Number.isNaN(n.getTime())) return null;
  n.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - n.getTime()) / 86400000);
}

export type CountdownKind = 'done' | 'none' | 'overdue' | 'today' | 'upcoming';

export interface CountdownNote {
  kind: 'before' | 'onDay' | 'after';
  gap: number;
}

export interface CountdownInfo {
  kind: CountdownKind;
  /** Absolute day count to display (null for done/none). */
  days: number | null;
  /** Whether an upcoming task is within the 14-day "soon" window. */
  soon: boolean;
  /** Bar fill 0–100. */
  urgency: number;
  /** Relationship to the wedding date, when both are known. */
  note: CountdownNote | null;
}

/** Derive the detail-panel countdown descriptor for a task. */
export function taskCountdown(
  task: Task,
  wedding: Wedding,
  now: Date = new Date(),
): CountdownInfo {
  if (task.done) {
    return { kind: 'done', days: null, soon: false, urgency: 100, note: null };
  }
  const dd = task.due ? daysUntil(task.due, now) : null;
  if (dd === null) {
    return { kind: 'none', days: null, soon: false, urgency: 0, note: null };
  }

  const dWed = daysUntil(wedding.date, now);
  let note: CountdownNote | null = null;
  if (dWed !== null) {
    const gap = dWed - dd;
    note = { kind: gap > 0 ? 'before' : gap === 0 ? 'onDay' : 'after', gap };
  }

  if (dd < 0) {
    return { kind: 'overdue', days: Math.abs(dd), soon: false, urgency: 100, note };
  }
  if (dd === 0) {
    return { kind: 'today', days: 0, soon: true, urgency: 100, note };
  }
  const urgency = Math.max(6, Math.min(100, Math.round((1 - dd / 90) * 100)));
  return { kind: 'upcoming', days: dd, soon: dd <= 14, urgency, note };
}

export type NotificationKind = 'bad' | 'warn' | 'info';

export interface Notification {
  kind: NotificationKind;
  icon: string;
  /** Raw entity title (not translated). */
  title: string;
  page: 'tasks' | 'budget';
  sort: number;
  /** i18n message descriptor resolved in the presentation layer. */
  message: { key: string; count?: number; amount?: number };
}

/** Derive the notification list (overdue/soon tasks + outstanding payments). */
export function getNotifications(
  state: { tasks: Task[]; budget: BudgetItem[] },
  now: Date = new Date(),
): Notification[] {
  const out: Notification[] = [];

  for (const t of state.tasks) {
    if (t.done || !t.due) continue;
    const dd = daysUntil(t.due, now);
    if (dd === null) continue;
    if (dd < 0) {
      out.push({
        kind: 'bad',
        icon: 'event_busy',
        title: t.title,
        page: 'tasks',
        sort: dd,
        message: { key: 'notif.overdue', count: Math.abs(dd) },
      });
    } else if (dd <= 14) {
      out.push({
        kind: 'warn',
        icon: 'schedule',
        title: t.title,
        page: 'tasks',
        sort: dd + 0.5,
        message:
          dd === 0
            ? { key: 'notif.dueToday' }
            : { key: 'notif.dueIn', count: dd },
      });
    }
  }

  for (const b of state.budget) {
    if (b.paid || (+b.actual || 0) <= 0) continue;
    out.push({
      kind: 'info',
      icon: 'account_balance_wallet',
      title: b.item,
      page: 'budget',
      sort: 1000,
      message: { key: 'notif.outstanding', amount: b.actual },
    });
  }

  return out.sort((a, b) => a.sort - b.sort);
}

export interface TaskCalendarDay {
  iso: string;
  isToday: boolean;
  isPast: boolean;
  tasks: Task[];
}

function compareCalendarDayTasks(a: Task, b: Task): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const stageRank = (t: Task) => {
    const s = taskStage(t);
    return s === 'inProgress' ? 0 : s === 'todo' ? 1 : 2;
  };
  const rankDiff = stageRank(a) - stageRank(b);
  if (rankDiff !== 0) return rankDiff;
  return a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id, 'en');
}

/**
 * Build an ordered horizontal `daysCount`-day window starting at `startIso`
 * with tasks placed strictly by valid local `YYYY-MM-DD` due date.
 */
export function buildTaskCalendarWindow(
  tasks: readonly Task[],
  startIso: string,
  daysCount = 7,
  now: Date = new Date(),
): TaskCalendarDay[] {
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const todayIso = toLocalISODate(safeNow);
  const normalizedStart = parseISODateLocal(startIso) ? startIso.trim() : todayIso;
  const count = Math.max(1, Math.floor(daysCount));

  const byDate = new Map<string, Task[]>();
  const days: TaskCalendarDay[] = [];

  for (let i = 0; i < count; i += 1) {
    const iso = addDaysLocal(normalizedStart, i);
    const list: Task[] = [];
    byDate.set(iso, list);
    days.push({
      iso,
      isToday: iso === todayIso,
      isPast: iso < todayIso,
      tasks: list,
    });
  }

  for (const task of tasks) {
    if (!task.due) continue;
    const parsed = parseISODateLocal(task.due);
    if (!parsed) continue;
    const iso = toLocalISODate(parsed);
    const bucket = byDate.get(iso);
    if (bucket) bucket.push(task);
  }

  for (const day of days) {
    if (day.tasks.length > 1) {
      day.tasks.sort(compareCalendarDayTasks);
    }
  }

  return days;
}

/**
 * Find the most relevant due date (`YYYY-MM-DD`) for jumping the calendar
 * when the visible window has no tasks:
 * 1. Nearest today-or-future open task due date
 * 2. Most recent overdue open task due date
 * 3. Any valid dated completed task (closest to today)
 */
export function nearestTaskDueDate(
  tasks: readonly Task[],
  now: Date = new Date(),
): string | null {
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const todayIso = toLocalISODate(safeNow);

  const openUpcoming: string[] = [];
  const openOverdue: string[] = [];
  const doneDated: string[] = [];

  for (const task of tasks) {
    if (!task.due) continue;
    const parsed = parseISODateLocal(task.due);
    if (!parsed) continue;
    const iso = toLocalISODate(parsed);
    if (task.done) {
      doneDated.push(iso);
    } else if (iso >= todayIso) {
      openUpcoming.push(iso);
    } else {
      openOverdue.push(iso);
    }
  }

  if (openUpcoming.length > 0) {
    openUpcoming.sort();
    return openUpcoming[0];
  }
  if (openOverdue.length > 0) {
    openOverdue.sort();
    return openOverdue[openOverdue.length - 1];
  }
  if (doneDated.length > 0) {
    doneDated.sort();
    return doneDated[doneDated.length - 1];
  }
  return null;
}

export type TaskTimelineBucketKey = 'overdue' | 'today' | 'soon' | 'upcoming' | 'unscheduled' | 'done';

export interface TaskTimelineGroup {
  key: TaskTimelineBucketKey;
  tasks: Task[];
}

const TIMELINE_BUCKET_ORDER: readonly TaskTimelineBucketKey[] = [
  'overdue',
  'today',
  'soon',
  'upcoming',
  'unscheduled',
  'done',
];

/**
 * Partition every task into chronological timeline buckets so undated or
 * invalid-date tasks are preserved cleanly in `unscheduled`.
 */
export function groupTasksForTimeline(
  tasks: readonly Task[],
  now: Date = new Date(),
): TaskTimelineGroup[] {
  const buckets: Record<TaskTimelineBucketKey, { task: Task; dd: number | null }[]> = {
    overdue: [],
    today: [],
    soon: [],
    upcoming: [],
    unscheduled: [],
    done: [],
  };

  for (const task of tasks) {
    if (task.done) {
      buckets.done.push({ task, dd: task.due ? daysUntil(task.due, now) : null });
      continue;
    }
    const dd = task.due ? daysUntil(task.due, now) : null;
    if (dd === null) {
      buckets.unscheduled.push({ task, dd: null });
    } else if (dd < 0) {
      buckets.overdue.push({ task, dd });
    } else if (dd === 0) {
      buckets.today.push({ task, dd });
    } else if (dd <= 14) {
      buckets.soon.push({ task, dd });
    } else {
      buckets.upcoming.push({ task, dd });
    }
  }

  const result: TaskTimelineGroup[] = [];
  for (const key of TIMELINE_BUCKET_ORDER) {
    const list = buckets[key];
    if (list.length === 0) continue;
    list.sort((a, b) => {
      if (key === 'unscheduled') {
        return a.task.title.localeCompare(b.task.title, 'en', { sensitivity: 'base' });
      }
      const ad = a.dd ?? Number.MAX_SAFE_INTEGER;
      const bd = b.dd ?? Number.MAX_SAFE_INTEGER;
      if (ad !== bd) return key === 'done' ? bd - ad : ad - bd;
      return a.task.title.localeCompare(b.task.title, 'en', { sensitivity: 'base' });
    });
    result.push({ key, tasks: list.map((entry) => entry.task) });
  }
  return result;
}
