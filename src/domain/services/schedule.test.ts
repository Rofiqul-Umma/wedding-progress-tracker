import { describe, it, expect } from 'vitest';
import type { Task, Wedding } from '@domain/entities/types';
import {
  addDaysLocal,
  buildTaskCalendarWindow,
  daysUntil,
  getNotifications,
  groupTasksForTimeline,
  nearestTaskDueDate,
  taskCountdown,
  toLocalISODate,
} from './schedule';

const NOW = new Date('2026-06-15T12:00:00');
const wedding: Wedding = {
  p1: 'A',
  p2: 'B',
  date: '2026-09-14',
  venue: '',
  budget: 0,
  avatar1: '',
  avatar2: '',
};

const task = (over: Partial<Task> = {}): Task => ({
  id: 't' + Math.random(),
  title: 'Task',
  due: '',
  done: false,
  cat: '',
  created: '09:00 AM',
  ...over,
});

describe('daysUntil', () => {
  it('returns null for an empty or invalid calendar date', () => {
    expect(daysUntil('', NOW)).toBeNull();
    expect(daysUntil('2026-02-30', NOW)).toBeNull();
    expect(daysUntil('2026-13-01', NOW)).toBeNull();
    expect(daysUntil('not-a-date', NOW)).toBeNull();
    expect(daysUntil('2026/06/15', NOW)).toBeNull();
  });
  it('returns 0 for today', () => {
    expect(daysUntil('2026-06-15', NOW)).toBe(0);
  });
  it('returns a positive count for the future', () => {
    expect(daysUntil('2026-06-20', NOW)).toBe(5);
  });
  it('returns a negative count for the past', () => {
    expect(daysUntil('2026-06-10', NOW)).toBe(-5);
  });
});

describe('taskCountdown', () => {
  it('marks a completed task as done', () => {
    const info = taskCountdown(task({ done: true, due: '2026-06-20' }), wedding, NOW);
    expect(info.kind).toBe('done');
    expect(info.days).toBeNull();
    expect(info.urgency).toBe(100);
  });

  it('marks a task without a due date as none', () => {
    const info = taskCountdown(task({ due: '' }), wedding, NOW);
    expect(info.kind).toBe('none');
    expect(info.days).toBeNull();
  });

  it('reports overdue tasks with an absolute day count', () => {
    const info = taskCountdown(task({ due: '2026-06-10' }), wedding, NOW);
    expect(info.kind).toBe('overdue');
    expect(info.days).toBe(5);
  });

  it('reports a task due today', () => {
    const info = taskCountdown(task({ due: '2026-06-15' }), wedding, NOW);
    expect(info.kind).toBe('today');
    expect(info.days).toBe(0);
    expect(info.soon).toBe(true);
  });

  it('flags upcoming tasks within 14 days as soon', () => {
    expect(taskCountdown(task({ due: '2026-06-20' }), wedding, NOW).soon).toBe(true);
    expect(taskCountdown(task({ due: '2026-08-01' }), wedding, NOW).soon).toBe(false);
  });

  it('describes the gap to the wedding day', () => {
    const before = taskCountdown(task({ due: '2026-06-20' }), wedding, NOW);
    expect(before.note?.kind).toBe('before');
    const onDay = taskCountdown(task({ due: '2026-09-14' }), wedding, NOW);
    expect(onDay.note?.kind).toBe('onDay');
    const after = taskCountdown(task({ due: '2026-10-01' }), wedding, NOW);
    expect(after.note?.kind).toBe('after');
  });
});

describe('getNotifications', () => {
  it('surfaces overdue and soon tasks plus outstanding payments, sorted', () => {
    const state = {
      tasks: [
        task({ title: 'Overdue', due: '2026-06-10' }),
        task({ title: 'Soon', due: '2026-06-18' }),
        task({ title: 'Far', due: '2026-08-30' }),
        task({ title: 'Done', due: '2026-06-01', done: true }),
      ],
      budget: [
        { id: 'b1', category: 'Cake', item: 'Cake', estimated: 0, actual: 900, paid: false },
        { id: 'b2', category: 'Venue', item: 'Venue', estimated: 0, actual: 100, paid: true },
      ],
    };
    const notes = getNotifications(state, NOW);
    const titles = notes.map((n) => n.title);
    expect(titles).toContain('Overdue');
    expect(titles).toContain('Soon');
    expect(titles).not.toContain('Far');
    expect(titles).not.toContain('Done');
    // overdue sorts first (negative sort key), payment last (sort 1000)
    expect(notes[0].title).toBe('Overdue');
    expect(notes[notes.length - 1].message.key).toBe('notif.outstanding');
  });

  it('ignores paid or zero-value payments', () => {
    const notes = getNotifications({
      tasks: [],
      budget: [{ id: 'b', category: '', item: 'x', estimated: 0, actual: 0, paid: false }],
    });
    expect(notes).toHaveLength(0);
  });
});

describe('local date & calendar window helpers', () => {
  it('formats and offsets local dates across month and leap-year boundaries', () => {
    expect(toLocalISODate(NOW)).toBe('2026-06-15');
    expect(addDaysLocal('2026-02-27', 3)).toBe('2026-03-02');
    expect(addDaysLocal('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysLocal('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('builds a 7-day calendar window, stacking multi-task days cleanly and ignoring invalid dates', () => {
    const sample: Task[] = [
      task({ id: 'a', title: 'Done today', due: '2026-06-15', done: true }),
      task({ id: 'b', title: 'Zebra', due: '2026-06-15' }),
      task({ id: 'c', title: 'Active today', due: '2026-06-15', inProgress: true }),
      task({ id: 'd', title: 'No date', due: '' }),
      task({ id: 'e', title: 'Bad date', due: '2026-02-31' }),
      task({ id: 'f', title: 'Out of window', due: '2026-06-25' }),
    ];

    const days = buildTaskCalendarWindow(sample, '2026-06-13', 7, NOW);
    expect(days).toHaveLength(7);
    expect(days[0].iso).toBe('2026-06-13');
    expect(days[0].isPast).toBe(true);
    expect(days[2]).toMatchObject({ iso: '2026-06-15', isToday: true, isPast: false });
    expect(days[2].tasks.map((t) => t.title)).toEqual(['Active today', 'Zebra', 'Done today']);
    expect(days.flatMap((d) => d.tasks)).toHaveLength(3);
  });

  it('picks the nearest upcoming open date before falling back to overdue or done', () => {
    expect(nearestTaskDueDate([], NOW)).toBeNull();
    expect(
      nearestTaskDueDate(
        [
          task({ due: '2026-06-05' }),
          task({ due: '2026-07-10' }),
          task({ due: '2026-06-20' }),
        ],
        NOW,
      ),
    ).toBe('2026-06-20');
    expect(
      nearestTaskDueDate(
        [task({ due: '2026-06-01' }), task({ due: '2026-06-10' })],
        NOW,
      ),
    ).toBe('2026-06-10');
    expect(
      nearestTaskDueDate([task({ due: '2026-05-01', done: true })], NOW),
    ).toBe('2026-05-01');
  });

  it('partitions all tasks into timeline groups including undated items', () => {
    const sample: Task[] = [
      task({ title: 'Overdue', due: '2026-06-10' }),
      task({ title: 'Today', due: '2026-06-15' }),
      task({ title: 'Soon', due: '2026-06-20' }),
      task({ title: 'Later', due: '2026-08-01' }),
      task({ title: 'Undated', due: '' }),
      task({ title: 'Finished', due: '2026-06-01', done: true }),
    ];
    const groups = groupTasksForTimeline(sample, NOW);
    expect(groups.map((g) => g.key)).toEqual([
      'overdue',
      'today',
      'soon',
      'upcoming',
      'unscheduled',
      'done',
    ]);
    expect(groups.find((group) => group.key === 'today')?.tasks.map((item) => item.title)).toEqual(['Today']);
    expect(groups.flatMap((g) => g.tasks)).toHaveLength(6);
  });
});
