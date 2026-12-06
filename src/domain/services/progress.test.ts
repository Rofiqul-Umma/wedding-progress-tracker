import { describe, it, expect } from 'vitest';
import type { Guest, SeserahanItem, Task, Vendor } from '@domain/entities/types';
import {
  tasksDone,
  openTasks,
  taskPct,
  taskOverviewStats,
  sesDone,
  sesOpen,
  sesPct,
  contentsProgress,
  effectiveSeserahanStatus,
  vendorsBooked,
  vendorCategories,
  guestsTotalPax,
  attendingPax,
  declinedPax,
  guestsCountByRsvp,
  guestsAttendingCount,
  guestsDeclinedCount,
  guestCashContribution,
  guestTransferContribution,
  guestMonetaryContribution,
  guestHasGift,
  guestHasContribution,
  guestsCashTotal,
  guestsTransferTotal,
  guestsMonetaryTotal,
  guestsWithGiftsCount,
  guestsWithMonetaryContributions,
  guestsInvitedPct,
} from './progress';

const task = (done: boolean, over: Partial<Task> = {}): Task => ({
  id: 't' + Math.random(),
  title: '',
  due: '',
  done,
  cat: '',
  created: '',
  ...over,
});

const ses = (
  status: SeserahanItem['status'],
  contents: SeserahanItem['contents'] = [],
): SeserahanItem => ({
  id: 's' + Math.random(),
  name: '',
  category: '',
  qty: 1,
  cost: 0,
  status,
  contents,
  url: '',
  image: '',
  notes: '',
});

/** Shorthand for a bundle line; only `done` matters to these assertions. */
const content = (done: boolean) => ({
  id: 'c' + Math.random(),
  name: 'x',
  qty: 1,
  done,
});

const vendor = (status: Vendor['status'], category: string): Vendor => ({
  id: 'v' + Math.random(),
  name: '',
  category,
  contact: '',
  phone: '',
  social: '',
  cost: 0,
  items: [],
  status,
  notes: '',
});

describe('task progress', () => {
  const tasks = [task(true), task(true), task(false)];
  it('counts done, open, and percentage', () => {
    expect(tasksDone(tasks)).toBe(2);
    expect(openTasks(tasks)).toBe(1);
    expect(taskPct(tasks)).toBe(67);
  });
  it('returns 0% for an empty list', () => {
    expect(taskPct([])).toBe(0);
  });
});

describe('taskOverviewStats', () => {
  const NOW = new Date('2026-06-15T12:00:00');

  it('handles zero tasks safely without NaN or ticks', () => {
    expect(taskOverviewStats([], NOW)).toEqual({
      total: 0,
      todo: 0,
      inProgress: 0,
      done: 0,
      open: 0,
      overdue: 0,
      upcoming14d: 0,
      todoPct: 0,
      inProgressPct: 0,
      donePct: 0,
      overduePct: 0,
      ticks: { todo: 0, inProgress: 0, done: 0 },
    });
  });

  it('counts stages, overdue, and 14-day upcoming deadlines with exact tick & pct sums', () => {
    const sample: Task[] = [
      task(false, { due: '2026-06-10' }), // overdue
      task(false, { inProgress: true, due: '2026-06-15' }), // today -> upcoming14d
      task(false, { due: '2026-06-29' }), // +14d -> upcoming14d
      task(false, { due: '2026-06-30' }), // +15d -> not upcoming14d
      task(false, { due: '' }), // undated
      task(true, { due: '2026-06-01' }), // completed overdue date ignored in overdue/upcoming
    ];

    const stats = taskOverviewStats(sample, NOW);
    expect(stats.total).toBe(6);
    expect(stats.todo).toBe(4);
    expect(stats.inProgress).toBe(1);
    expect(stats.done).toBe(1);
    expect(stats.open).toBe(5);
    expect(stats.overdue).toBe(1);
    expect(stats.upcoming14d).toBe(2);
    expect(stats.todoPct + stats.inProgressPct + stats.donePct).toBe(100);
    expect(stats.ticks.todo + stats.ticks.inProgress + stats.ticks.done).toBe(32);
    expect(stats.ticks.inProgress).toBeGreaterThanOrEqual(1);
    expect(stats.ticks.done).toBeGreaterThanOrEqual(1);
  });

  it('guarantees at least 1 tick for small non-zero stages even under heavy skew', () => {
    const skewed: Task[] = [
      ...Array.from({ length: 199 }, () => task(false)),
      task(true),
    ];
    const stats = taskOverviewStats(skewed, NOW, 32);
    expect(stats.ticks.todo).toBe(31);
    expect(stats.ticks.inProgress).toBe(0);
    expect(stats.ticks.done).toBe(1);
  });
});

describe('seserahan progress', () => {
  const items = [ses('finished'), ses('onProgress'), ses('pending'), ses('finished')];
  it('counts finished, open, and percentage', () => {
    expect(sesDone(items)).toBe(2);
    expect(sesOpen(items)).toBe(2);
    expect(sesPct(items)).toBe(50);
  });
  it('returns 0% for an empty list', () => {
    expect(sesPct([])).toBe(0);
  });
});

describe('seserahan bundles', () => {
  it('reports no progress for a tray without contents', () => {
    expect(contentsProgress(ses('pending'))).toBeNull();
  });

  it('counts ticked contents', () => {
    const item = ses('pending', [content(true), content(false), content(false)]);
    expect(contentsProgress(item)).toEqual({ done: 1, total: 3 });
  });

  it('keeps the hand-set status when there are no contents', () => {
    expect(effectiveSeserahanStatus(ses('onProgress'))).toBe('onProgress');
  });

  it('derives the status from the checklist', () => {
    expect(effectiveSeserahanStatus(ses('finished', [content(false), content(false)]))).toBe(
      'pending',
    );
    expect(effectiveSeserahanStatus(ses('pending', [content(true), content(false)]))).toBe(
      'onProgress',
    );
    expect(effectiveSeserahanStatus(ses('pending', [content(true), content(true)]))).toBe(
      'finished',
    );
  });

  it('counts a fully ticked bundle as done despite a stale stored status', () => {
    const items = [ses('pending', [content(true), content(true)]), ses('pending')];
    expect(sesDone(items)).toBe(1);
    expect(sesOpen(items)).toBe(1);
    expect(sesPct(items)).toBe(50);
  });
});

describe('vendor progress', () => {
  const vendors = [
    vendor('paid', 'Venue'),
    vendor('booked', 'Florals'),
    vendor('inquiry', 'Venue'),
  ];
  it('counts vendors past the inquiry stage', () => {
    expect(vendorsBooked(vendors)).toBe(2);
  });
  it('counts distinct categories', () => {
    expect(vendorCategories(vendors)).toBe(2);
  });
});

describe('guest progress', () => {
  const guest = (rsvp: Guest['rsvp'], pax: number): Guest => ({
    id: 'g' + Math.random(),
    name: '',
    category: '',
    rsvp,
    pax,
    table: '',
    phone: '',
    dietary: '',
    notes: '',
  });

  const guests: Guest[] = [
    guest('attending', 2),
    guest('attending', 1),
    guest('declined', 3),
    guest('declined', 1),
  ];

  it('calculates total pax', () => {
    expect(guestsTotalPax(guests)).toBe(7);
  });

  it('calculates pax by rsvp status', () => {
    expect(attendingPax(guests)).toBe(3);
    expect(declinedPax(guests)).toBe(4);
  });

  it('calculates counts by rsvp status', () => {
    expect(guestsAttendingCount(guests)).toBe(2);
    expect(guestsDeclinedCount(guests)).toBe(2);
    expect(guestsCountByRsvp(guests)).toEqual({
      attending: 2,
      declined: 2,
    });
  });

  it('calculates guest invited percentage', () => {
    expect(guestsInvitedPct([])).toBe(0);
    expect(guestsInvitedPct(guests)).toBe(50);
  });

  it('calculates guest cash, transfer, monetary totals, and gift counts safely', () => {
    const sample: Guest[] = [
      { ...guest('attending', 2), id: 'g1', cashAmount: 125.25, transferAmount: 0.1 },
      { ...guest('attending', 1), id: 'g2', transferAmount: 200, giftDescription: '  Toaster  ' },
      { ...guest('declined', 1), id: 'g3', cashAmount: -50, transferAmount: Number.NaN, giftDescription: '   ' },
      { ...guest('declined', 1), id: 'g4', giftDescription: 'Dinnerware set' },
    ];

    expect(guestCashContribution(sample[0])).toBe(125.25);
    expect(guestTransferContribution(sample[0])).toBe(0.1);
    expect(guestMonetaryContribution(sample[0])).toBe(125.35);
    expect(guestCashContribution(sample[2])).toBe(0);
    expect(guestTransferContribution(sample[2])).toBe(0);
    expect(guestHasGift(sample[1])).toBe(true);
    expect(guestHasGift(sample[2])).toBe(false);
    expect(guestHasContribution(sample[2])).toBe(false);
    expect(guestHasContribution(sample[3])).toBe(true);

    expect(guestsCashTotal(sample)).toBe(125.25);
    expect(guestsTransferTotal(sample)).toBe(200.1);
    expect(guestsMonetaryTotal(sample)).toBe(325.35);
    expect(guestsWithGiftsCount(sample)).toBe(2);
    expect(guestsWithMonetaryContributions(sample).map((g) => g.id)).toEqual(['g1', 'g2']);
  });
});
