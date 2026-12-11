import type { PlanState, ShoppingItem } from '@domain/entities/types';
import { nextShoppingStatus, type ShoppingStatus } from '@domain/value-objects/status';
import { shoppingLineTotal } from '@domain/services/budget';
import { addTo, insertInto, removeFrom } from './_collection';
import { uid } from './id';

export type ShoppingSort =
  | 'status-recent'
  | 'name-asc'
  | 'name-desc'
  | 'price-asc'
  | 'price-desc';

/**
 * Guarantee a strictly increasing timestamp for status changes so rapid consecutive
 * updates always place the most recently changed item first.
 */
function nextStatusTimestamp(items: readonly ShoppingItem[], now: number): number {
  let max = 0;
  for (const item of items) {
    if (
      typeof item.statusUpdatedAt === 'number' &&
      Number.isFinite(item.statusUpdatedAt) &&
      item.statusUpdatedAt > max
    ) {
      max = item.statusUpdatedAt;
    }
  }
  return Math.max(now, max + 1);
}

export function addShopping(
  state: PlanState,
  data: Omit<ShoppingItem, 'id'>,
): PlanState {
  return { ...state, shopping: addTo(state.shopping, { id: uid(), ...data }) };
}

export function updateShopping(
  state: PlanState,
  id: string,
  patch: Partial<ShoppingItem>,
  now: number = Date.now(),
): PlanState {
  const existing = state.shopping.find((i) => i.id === id);
  if (!existing) return state;

  const statusChanged =
    patch.status !== undefined && patch.status !== existing.status;
  const nextPatch: Partial<ShoppingItem> =
    statusChanged && patch.statusUpdatedAt === undefined
      ? { ...patch, statusUpdatedAt: nextStatusTimestamp(state.shopping, now) }
      : patch;

  return {
    ...state,
    shopping: state.shopping.map((i) =>
      i.id === id ? { ...i, ...nextPatch } : i,
    ),
  };
}

type ShoppingStatusSnapshot = Pick<ShoppingItem, 'status' | 'statusUpdatedAt'>;

export interface ShoppingStatusChange {
  id: string;
  before: ShoppingStatusSnapshot;
  after: ShoppingStatusSnapshot;
}

export function prepareShoppingStatusChange(
  state: PlanState,
  id: string,
  status: ShoppingStatus,
  now = Date.now(),
): ShoppingStatusChange | null {
  const item = state.shopping.find((item) => item.id === id);
  if (!item || item.status === status) return null;
  return {
    id,
    before: { status: item.status, statusUpdatedAt: item.statusUpdatedAt },
    after: { status, statusUpdatedAt: nextStatusTimestamp(state.shopping, now) },
  };
}

export function applyShoppingStatusChange(
  state: PlanState,
  { id, before, after }: ShoppingStatusChange,
): PlanState {
  const item = state.shopping.find((item) => item.id === id);
  if (item?.status !== before.status || item.statusUpdatedAt !== before.statusUpdatedAt) return state;
  return {
    ...state,
    shopping: state.shopping.map((item) => {
      if (item.id !== id) return item;
      const next: ShoppingItem = { ...item, status: after.status };
      if (after.statusUpdatedAt !== undefined) next.statusUpdatedAt = after.statusUpdatedAt;
      else delete next.statusUpdatedAt;
      return next;
    }),
  };
}

export interface ShoppingRemoval {
  state: PlanState;
  removed: ShoppingItem | null;
  index: number;
}

export function deleteShopping(state: PlanState, id: string): ShoppingRemoval {
  const r = removeFrom(state.shopping, id);
  return {
    state: { ...state, shopping: r.list },
    removed: r.removed,
    index: r.index,
  };
}

export function insertShopping(
  state: PlanState,
  item: ShoppingItem,
  index: number,
): PlanState {
  return { ...state, shopping: insertInto(state.shopping, item, index) };
}

/** Advance a shopping item to the next status in the lifecycle and stamp `statusUpdatedAt`. */
export function cycleShoppingStatus(
  state: PlanState,
  id: string,
  now: number = Date.now(),
): PlanState {
  const target = state.shopping.find((i) => i.id === id);
  if (!target) return state;
  const stamp = nextStatusTimestamp(state.shopping, now);
  return {
    ...state,
    shopping: state.shopping.map((i) =>
      i.id === id
        ? { ...i, status: nextShoppingStatus(i.status), statusUpdatedAt: stamp }
        : i,
    ),
  };
}

/** Sort shopping items using the selected sort order (default: most recently changed status first). */
export function sortShoppingItems(
  items: readonly ShoppingItem[],
  sort: ShoppingSort,
): ShoppingItem[] {
  const copy = [...items];
  switch (sort) {
    case 'name-asc':
      return copy.sort((a, b) =>
        (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }),
      );
    case 'name-desc':
      return copy.sort((a, b) =>
        (b.name || '').localeCompare(a.name || '', undefined, { sensitivity: 'base' }),
      );
    case 'price-asc':
      return copy.sort((a, b) => shoppingLineTotal(a) - shoppingLineTotal(b));
    case 'price-desc':
      return copy.sort((a, b) => shoppingLineTotal(b) - shoppingLineTotal(a));
    case 'status-recent':
    default:
      return copy.sort((a, b) => (b.statusUpdatedAt ?? 0) - (a.statusUpdatedAt ?? 0));
  }
}
