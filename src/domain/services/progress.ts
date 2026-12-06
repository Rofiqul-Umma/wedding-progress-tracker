import type {
  Guest,
  SeserahanItem,
  ShoppingItem,
  Task,
  Vendor,
} from '@domain/entities/types';
import { daysUntil } from '@domain/services/schedule';
import type {
  GuestInvitationType,
  GuestSide,
  RsvpStatus,
  SeserahanStatus,
} from '@domain/value-objects/status';
import { taskStage } from '@domain/value-objects/taskStage';

/* ---- Tasks ---- */
export function tasksDone(tasks: Task[]): number {
  return tasks.filter((t) => t.done).length;
}
export function openTasks(tasks: Task[]): number {
  return tasks.filter((t) => !t.done).length;
}
export function taskPct(tasks: Task[]): number {
  return tasks.length ? Math.round((tasksDone(tasks) / tasks.length) * 100) : 0;
}

export interface TaskOverviewStats {
  total: number;
  todo: number;
  inProgress: number;
  done: number;
  open: number;
  overdue: number;
  upcoming14d: number;
  todoPct: number;
  inProgressPct: number;
  donePct: number;
  overduePct: number;
  ticks: {
    todo: number;
    inProgress: number;
    done: number;
  };
}

function distributeInt(counts: readonly [number, number, number], targetSum: number, floorOneWhenNonZero: boolean): [number, number, number] {
  const sum = counts[0] + counts[1] + counts[2];
  if (sum <= 0 || targetSum <= 0) return [0, 0, 0];

  const nonZeroCount = counts.filter((c) => c > 0).length;
  const reserve = floorOneWhenNonZero && targetSum >= nonZeroCount ? nonZeroCount : 0;
  const bases: [number, number, number] = [
    reserve && counts[0] > 0 ? 1 : 0,
    reserve && counts[1] > 0 ? 1 : 0,
    reserve && counts[2] > 0 ? 1 : 0,
  ];

  const pool = targetSum - (bases[0] + bases[1] + bases[2]);
  const exact = counts.map((c) => (c / sum) * pool);
  const ints: [number, number, number] = [
    bases[0] + Math.floor(exact[0]),
    bases[1] + Math.floor(exact[1]),
    bases[2] + Math.floor(exact[2]),
  ];

  const remainder = targetSum - (ints[0] + ints[1] + ints[2]);
  const order = [0, 1, 2]
    .filter((idx) => counts[idx] > 0)
    .sort((a, b) => {
      const fracDiff = (exact[b] - Math.floor(exact[b])) - (exact[a] - Math.floor(exact[a]));
      return fracDiff !== 0 ? fracDiff : counts[b] - counts[a];
    });
  for (let i = 0; i < remainder; i += 1) {
    ints[order[i % order.length]] += 1;
  }
  return ints;
}

/**
 * Pure analytics snapshot for the Tasks overview Bento, percentage breakdown,
 * and discrete vertical tick-bar visualization.
 */
export function taskOverviewStats(
  tasks: readonly Task[],
  now: Date = new Date(),
  totalTicks = 32,
): TaskOverviewStats {
  let todo = 0;
  let inProgress = 0;
  let done = 0;
  let overdue = 0;
  let upcoming14d = 0;

  for (const task of tasks) {
    const stage = taskStage(task);
    if (stage === 'done') {
      done += 1;
      continue;
    }
    if (stage === 'inProgress') inProgress += 1;
    else todo += 1;

    const dd = task.due ? daysUntil(task.due, now) : null;
    if (dd !== null) {
      if (dd < 0) overdue += 1;
      else if (dd <= 14) upcoming14d += 1;
    }
  }

  const total = tasks.length;
  const open = todo + inProgress;
  const [todoPct, inProgressPct, donePct] = distributeInt([todo, inProgress, done], 100, false);
  const [todoTicks, inProgressTicks, doneTicks] = distributeInt([todo, inProgress, done], totalTicks, true);
  const overduePct = total > 0 ? Math.round((overdue / total) * 100) : 0;

  return {
    total,
    todo,
    inProgress,
    done,
    open,
    overdue,
    upcoming14d,
    todoPct,
    inProgressPct,
    donePct,
    overduePct,
    ticks: {
      todo: todoTicks,
      inProgress: inProgressTicks,
      done: doneTicks,
    },
  };
}

/* ---- Seserahan ---- */

/** How many of a tray's contents are ready, or null when it is not a bundle. */
export function contentsProgress(
  item: SeserahanItem,
): { done: number; total: number } | null {
  const contents = item.contents ?? [];
  if (!contents.length) return null;
  return { done: contents.filter((c) => c.done).length, total: contents.length };
}

/**
 * The status to display and count. A bundle derives it from its checklist, so
 * the chip can never contradict the items inside; a plain tray keeps the
 * hand-set value it cycles through on click.
 */
export function effectiveSeserahanStatus(item: SeserahanItem): SeserahanStatus {
  const progress = contentsProgress(item);
  if (!progress) return item.status;
  if (progress.done === progress.total) return 'finished';
  return progress.done === 0 ? 'pending' : 'onProgress';
}

export function sesDone(items: SeserahanItem[]): number {
  return items.filter((i) => effectiveSeserahanStatus(i) === 'finished').length;
}
export function sesOpen(items: SeserahanItem[]): number {
  return items.filter((i) => effectiveSeserahanStatus(i) !== 'finished').length;
}
export function sesPct(items: SeserahanItem[]): number {
  return items.length ? Math.round((sesDone(items) / items.length) * 100) : 0;
}

/* ---- Shopping ---- */
export function shopBought(items: ShoppingItem[]): number {
  return items.filter((i) => i.status === 'purchased').length;
}
export function shopPct(items: ShoppingItem[]): number {
  return items.length ? Math.round((shopBought(items) / items.length) * 100) : 0;
}

/* ---- Vendors ---- */
/** Vendors that are past the inquiry stage (booked or paid). */
export function vendorsBooked(vendors: Vendor[]): number {
  return vendors.filter((v) => v.status !== 'inquiry').length;
}
/** Number of distinct vendor categories. */
export function vendorCategories(vendors: Vendor[]): number {
  return new Set(vendors.map((v) => v.category?.trim() ?? '').filter(Boolean)).size;
}

/* ---- Guests ---- */
export function guestsTotalPax(guests: Guest[]): number {
  return guests.reduce((sum, g) => sum + Math.max(1, +g.pax || 1), 0);
}
export function attendingPax(guests: Guest[]): number {
  return guests
    .filter((g) => g.rsvp === 'attending')
    .reduce((sum, g) => sum + Math.max(1, +g.pax || 1), 0);
}
export function declinedPax(guests: Guest[]): number {
  return guests
    .filter((g) => g.rsvp === 'declined')
    .reduce((sum, g) => sum + Math.max(1, +g.pax || 1), 0);
}
export function guestsCountByRsvp(
  guests: Guest[],
): Record<RsvpStatus, number> {
  return {
    attending: guests.filter((g) => g.rsvp === 'attending').length,
    declined: guests.filter((g) => g.rsvp === 'declined').length,
  };
}
export function guestsAttendingCount(guests: Guest[]): number {
  return guests.filter((g) => g.rsvp === 'attending').length;
}
export function guestsDeclinedCount(guests: Guest[]): number {
  return guests.filter((g) => g.rsvp === 'declined').length;
}
/** Normalize a guest's side, defaulting legacy/unset values to 'both'. */
export function effectiveGuestSide(guest: Pick<Guest, 'side'>): GuestSide {
  return guest.side === 'p1' || guest.side === 'p2' ? guest.side : 'both';
}
export function guestsBySide(guests: Guest[], side: GuestSide): Guest[] {
  return guests.filter((g) => effectiveGuestSide(g) === side);
}
/** Normalize a guest's invitation type, defaulting legacy/unset values to 'digital'. */
export function effectiveGuestInvitationType(
  guest: Pick<Guest, 'invitationType'>,
): GuestInvitationType {
  return guest.invitationType === 'physical' ? 'physical' : 'digital';
}
export function guestsByInvitationType(
  guests: Guest[],
  type: GuestInvitationType,
): Guest[] {
  return guests.filter((g) => effectiveGuestInvitationType(g) === type);
}

const roundMoney = (n: number): number => Number(n.toFixed(6));
const nonNegativeFinite = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;

export function guestCashContribution(guest: Pick<Guest, 'cashAmount'>): number {
  return nonNegativeFinite(guest.cashAmount);
}

export function guestTransferContribution(guest: Pick<Guest, 'transferAmount'>): number {
  return nonNegativeFinite(guest.transferAmount);
}

export function guestMonetaryContribution(
  guest: Pick<Guest, 'cashAmount' | 'transferAmount'>,
): number {
  return roundMoney(guestCashContribution(guest) + guestTransferContribution(guest));
}

export function guestHasGift(guest: Pick<Guest, 'giftDescription'>): boolean {
  return Boolean(guest.giftDescription?.trim());
}

export function guestHasContribution(
  guest: Pick<Guest, 'cashAmount' | 'transferAmount' | 'giftDescription'>,
): boolean {
  return guestMonetaryContribution(guest) > 0 || guestHasGift(guest);
}

export function guestsCashTotal(guests: Guest[]): number {
  return roundMoney(guests.reduce((sum, g) => sum + guestCashContribution(g), 0));
}

export function guestsTransferTotal(guests: Guest[]): number {
  return roundMoney(guests.reduce((sum, g) => sum + guestTransferContribution(g), 0));
}

export function guestsMonetaryTotal(guests: Guest[]): number {
  return roundMoney(guestsCashTotal(guests) + guestsTransferTotal(guests));
}

export function guestsWithGiftsCount(guests: Guest[]): number {
  return guests.filter(guestHasGift).length;
}

export function guestsWithMonetaryContributions(guests: Guest[]): Guest[] {
  return guests.filter((g) => guestMonetaryContribution(g) > 0);
}

export function guestsInvitedPct(guests: Guest[]): number {
  return guests.length ? Math.round((guestsAttendingCount(guests) / guests.length) * 100) : 0;
}
