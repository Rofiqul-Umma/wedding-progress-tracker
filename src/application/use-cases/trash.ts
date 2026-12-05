import type { PlanCollectionKey, PlanState, TrashItem } from '@domain/entities/types';
import { insertInto } from './_collection';

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/** Build a collision-free Firestore-safe document ID for a trashed entity. */
export function trashIdFor(collection: PlanCollectionKey, itemId: string): string {
  return `${collection}_${itemId}`;
}

function extractTrashLabel(item: Record<string, unknown>): string {
  if (typeof item.name === 'string' && item.name.trim()) return item.name.trim();
  if (typeof item.title === 'string' && item.title.trim()) return item.title.trim();
  if (typeof item.item === 'string' && item.item.trim()) return item.item.trim();
  if (typeof item.content === 'string' && item.content.trim()) {
    const firstLine = item.content.trim().split(/\r?\n/)[0]?.trim() ?? '';
    return firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;
  }
  return '';
}

/** Drop trash entries whose 30-day retention window has elapsed. */
export function pruneExpiredTrash(
  trash: readonly TrashItem[],
  now: number = Date.now(),
): TrashItem[] {
  return trash.filter((entry) => now - entry.deletedAt <= TRASH_RETENTION_MS);
}

/** Record a removed entity in `state.trash` so it can be restored later. */
export function moveToTrash<T extends { id: string }>(
  state: PlanState,
  collection: PlanCollectionKey,
  item: T,
  now: number = Date.now(),
): PlanState {
  const id = trashIdFor(collection, item.id);
  const raw = item as unknown as Record<string, unknown>;
  const entry: TrashItem = {
    id,
    collection,
    label: extractTrashLabel(raw),
    deletedAt: now,
    data: raw,
  };
  const existing = (state.trash ?? []).filter((t) => t.id !== id);
  return { ...state, trash: [entry, ...existing] };
}

/** Restore a trashed entity back into its original collection. */
export function restoreFromTrash(
  state: PlanState,
  trashId: string,
): { state: PlanState; restored: TrashItem | null } {
  const trash = state.trash ?? [];
  const entry = trash.find((t) => t.id === trashId);
  if (!entry) return { state, restored: null };

  const rawData = entry.data as unknown;
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return { state, restored: null };
  }
  const item = rawData as { id?: unknown };
  if (typeof item.id !== 'string' || !item.id.trim()) {
    return { state, restored: null };
  }

  const nextTrash = trash.filter((t) => t.id !== trashId);
  const currentList = (state[entry.collection] ?? []) as unknown as Array<{ id: string }>;
  const alreadyPresent = currentList.some((x) => x.id === item.id);
  const nextList = alreadyPresent
    ? currentList
    : [...currentList, item as { id: string }];

  return {
    state: {
      ...state,
      [entry.collection]: nextList,
      trash: nextTrash,
    },
    restored: entry,
  };
}

/** Undo a soft-delete immediately by reinserting at `index` and removing from trash. */
export function insertAndUntrash<T extends { id: string }>(
  state: PlanState,
  collection: PlanCollectionKey,
  item: T,
  index: number,
): PlanState {
  const trashId = trashIdFor(collection, item.id);
  const nextTrash = (state.trash ?? []).filter((t) => t.id !== trashId);
  const currentList = (state[collection] ?? []) as unknown as T[];
  const nextList = currentList.some((x) => x.id === item.id)
    ? currentList
    : insertInto(currentList, item, index);
  return {
    ...state,
    [collection]: nextList,
    trash: nextTrash,
  };
}

/** Permanently remove a single entry from trash. */
export function permanentlyDeleteFromTrash(state: PlanState, trashId: string): PlanState {
  return {
    ...state,
    trash: (state.trash ?? []).filter((t) => t.id !== trashId),
  };
}

/** Permanently remove all entries from trash. */
export function emptyTrash(state: PlanState): PlanState {
  return { ...state, trash: [] };
}
