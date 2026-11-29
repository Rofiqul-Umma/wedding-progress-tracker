import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
  documentId,
  type CollectionReference,
  type DocumentReference,
} from 'firebase/firestore';
import { db } from './config';
import { migrate } from '@infrastructure/persistence/migrate';
import { diffPlan, PLAN_COLLECTIONS, type PlanDiff } from '@application/use-cases/roomDiff';
import type { PlanState, SyncCollectionKey } from '@domain/entities/types';

const MAX_BATCH_OPS = 500;
const SAFE_DOC_BYTES = 900 * 1024;
const HARD_DOC_BYTES = 1_040_000;

const ATTACHMENT_FIELD: Partial<Record<SyncCollectionKey, string>> = {
  tasks: 'attachment',
  shopping: 'image',
  seserahan: 'image',
};

type Batch = ReturnType<typeof writeBatch>;
type Ref = DocumentReference;

interface DocSnap {
  id: string;
  exists(): boolean;
  data(): Record<string, unknown> | undefined;
}

interface QuerySnap {
  docs: DocSnap[];
}

export interface PlanSpacePaths {
  root: Ref;
  collection(key: SyncCollectionKey): CollectionReference;
  item(key: SyncCollectionKey, id: string): Ref;
}

export interface PlanSpaceHandlers {
  onState(state: PlanState): void;
  onError(err: unknown): void;
  onAttachmentTooLarge?(): void;
  onLocalWrite?(diff: PlanDiff, next: PlanState): void;
}

export interface PlanSpaceConnection {
  save(next: PlanState): void;
  disconnect(): void;
}

function byteLength(obj: unknown): number {
  return new TextEncoder().encode(JSON.stringify(obj)).length;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function writeBigItem(
  ref: Ref,
  item: { id: string } & Record<string, unknown>,
  coll: SyncCollectionKey,
  onTooLarge?: () => void,
): Promise<void> {
  if (byteLength(item) <= HARD_DOC_BYTES) {
    await setDoc(ref, item);
    return;
  }
  const field = ATTACHMENT_FIELD[coll];
  const stripped = field ? { ...item, [field]: field === 'attachment' ? null : '' } : item;
  await setDoc(ref, stripped);
  onTooLarge?.();
}

/** Translate a plan diff into bounded Firestore writes for any plan-space path. */
export async function applyPlanDiff(
  paths: PlanSpacePaths,
  diff: PlanDiff,
  onTooLarge?: () => void,
): Promise<void> {
  const batchOps: Array<(batch: Batch) => void> = [];
  const bigWrites: Array<() => Promise<void>> = [];

  for (const coll of PLAN_COLLECTIONS) {
    const delta = diff.collections[coll];
    for (const item of delta.upserts) {
      const ref = paths.item(coll, item.id);
      if (byteLength(item) <= SAFE_DOC_BYTES) {
        batchOps.push((batch) => batch.set(ref, item));
      } else {
        bigWrites.push(() => writeBigItem(ref, item, coll, onTooLarge));
      }
    }
    for (const id of delta.deletes) {
      batchOps.push((batch) => batch.delete(paths.item(coll, id)));
    }
  }

  if (diff.settings) {
    batchOps.push((batch) => batch.set(paths.root, { settings: diff.settings }, { merge: true }));
  }
  if (diff.wedding) {
    batchOps.push((batch) => batch.set(paths.root, { wedding: diff.wedding }, { merge: true }));
  }

  for (const group of chunk(batchOps, MAX_BATCH_OPS)) {
    const batch = writeBatch(db);
    for (const operation of group) operation(batch);
    await batch.commit();
  }
  for (const write of bigWrites) await write();
}

export type PlanSpaceStatus = 'missing' | 'pending' | 'ready';

/** Distinguish a missing plan from a claimed but incompletely seeded plan. */
export async function planSpaceStatus(paths: PlanSpacePaths): Promise<PlanSpaceStatus> {
  const snap = await getDoc(paths.root);
  if (!snap.exists()) return 'missing';
  return snap.data()?.initializedAt ? 'ready' : 'pending';
}

export async function planSpaceExists(paths: PlanSpacePaths): Promise<boolean> {
  return (await planSpaceStatus(paths)) !== 'missing';
}

/** Whether first-time seeding completed; used to avoid adopting partial data. */
export async function planSpaceIsReady(paths: PlanSpacePaths): Promise<boolean> {
  return (await planSpaceStatus(paths)) === 'ready';
}

/**
 * Create a root document exactly once, then seed all plan collections. The
 * transaction winner is the only client allowed to seed, so a concurrent first
 * sign-in cannot overwrite another device's just-created plan.
 */
export async function createPlanSpace(
  paths: PlanSpacePaths,
  seed: PlanState,
): Promise<'created' | 'exists'> {
  const created = await runTransaction(db, async (tx) => {
    const snap = await tx.get(paths.root);
    if (snap.exists()) return false;
    tx.set(paths.root, {
      settings: seed.settings,
      wedding: seed.wedding,
      schemaVersion: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  });
  if (!created) return 'exists';
  try {
    await applyPlanDiff(paths, diffPlan(migrate({}), seed));
    await setDoc(
      paths.root,
      { initializedAt: serverTimestamp(), updatedAt: serverTimestamp() },
      { merge: true },
    );
    return 'created';
  } catch (err) {
    // Clean up unclaimed root if seeding failed so subsequent sign-ins can retry cleanly.
    await deleteDoc(paths.root).catch(() => {});
    throw err;
  }
}

/**
 * Overwrite an existing plan space with a complete new PlanState.
 * Upserts all items in the new state and deletes any documents currently
 * in Firestore that are absent in the new state.
 */
export async function overwritePlanSpace(
  paths: PlanSpacePaths,
  next: PlanState,
  onTooLarge?: () => void,
): Promise<void> {
  const batchOps: Array<(batch: Batch) => void> = [];
  const bigWrites: Array<() => Promise<void>> = [];

  for (const coll of PLAN_COLLECTIONS) {
    const q = query(paths.collection(coll), orderBy(documentId()));
    const snap = await getDocs(q);
    const existingIds = new Set(snap.docs.map((d) => d.id));
    const nextList = (next[coll] ?? []) as unknown as Array<{ id: string } & Record<string, unknown>>;
    const nextIds = new Set(nextList.map((i) => i.id));

    for (const item of nextList) {
      const ref = paths.item(coll, item.id);
      if (byteLength(item) <= SAFE_DOC_BYTES) {
        batchOps.push((batch) => batch.set(ref, item));
      } else {
        bigWrites.push(() => writeBigItem(ref, item, coll, onTooLarge));
      }
    }
    for (const id of existingIds) {
      if (!nextIds.has(id)) {
        batchOps.push((batch) => batch.delete(paths.item(coll, id)));
      }
    }
  }

  batchOps.push((batch) =>
    batch.set(
      paths.root,
      {
        settings: next.settings,
        wedding: next.wedding,
        schemaVersion: 1,
        initializedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  );

  for (const group of chunk(batchOps, MAX_BATCH_OPS)) {
    const batch = writeBatch(db);
    for (const operation of group) operation(batch);
    await batch.commit();
  }
  for (const write of bigWrites) await write();
}

/** Subscribe to and diff-save one complete remote plan space. */
export async function connectPlanSpace(
  paths: PlanSpacePaths,
  handlers: PlanSpaceHandlers,
): Promise<PlanSpaceConnection> {
  const cache: {
    settings?: unknown;
    wedding?: unknown;
    collections: Record<string, unknown[]>;
  } = { collections: {} };
  for (const coll of PLAN_COLLECTIONS) cache.collections[coll] = [];

  let baseline: PlanState | null = null;
  let hydrated = false;
  let docSeen = false;
  const seenCollections = new Set<SyncCollectionKey>();
  let writeChain: Promise<void> = Promise.resolve();
  // Preserve oversized local-only attachment/image payloads stripped from Firestore writes
  // so the subsequent `onSnapshot` echo does not wipe them from this device.
  const localOnlyPayloads = new Map<string, unknown>();

  const overlayLocalOnly = (coll: SyncCollectionKey, docs: unknown[]): unknown[] => {
    const field = ATTACHMENT_FIELD[coll];
    if (!field) return docs;
    return docs.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const obj = entry as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id : '';
      const key = `${coll}:${id}`;
      if (!localOnlyPayloads.has(key)) return entry;
      const remoteVal = obj[field];
      if (remoteVal) {
        localOnlyPayloads.delete(key);
        return entry;
      }
      return { ...obj, [field]: localOnlyPayloads.get(key) };
    });
  };

  const emit = () => {
    if (!docSeen || seenCollections.size !== PLAN_COLLECTIONS.length) return;
    const hydratedLocal = migrate({
      settings: cache.settings,
      wedding: cache.wedding,
      ...Object.fromEntries(
        PLAN_COLLECTIONS.map((coll) => [
          coll,
          overlayLocalOnly(coll, cache.collections[coll]),
        ]),
      ),
    });
    baseline = hydratedLocal;
    hydrated = true;
    handlers.onState(hydratedLocal);
  };

  const unsubs: Array<() => void> = [];
  unsubs.push(
    onSnapshot(
      paths.root,
      (snap: DocSnap) => {
        const data = snap.data() ?? {};
        cache.settings = data.settings;
        cache.wedding = data.wedding;
        docSeen = true;
        emit();
      },
      handlers.onError,
    ),
  );

  for (const coll of PLAN_COLLECTIONS) {
    const q = query(paths.collection(coll), orderBy(documentId()));
    unsubs.push(
      onSnapshot(
        q,
        (snap: QuerySnap) => {
          cache.collections[coll] = snap.docs.map((entry) => entry.data() ?? {});
          seenCollections.add(coll);
          emit();
        },
        handlers.onError,
      ),
    );
  }

  return {
    save(next) {
      if (!hydrated || !baseline) return;
      const diff = diffPlan(baseline, next);
      if (diff.isEmpty) return;
      for (const coll of PLAN_COLLECTIONS) {
        const field = ATTACHMENT_FIELD[coll];
        if (!field) continue;
        for (const item of diff.collections[coll].upserts) {
          const obj = item as Record<string, unknown>;
          const key = `${coll}:${item.id}`;
          if (byteLength(item) > HARD_DOC_BYTES && obj[field]) {
            localOnlyPayloads.set(key, obj[field]);
          } else {
            localOnlyPayloads.delete(key);
          }
        }
        for (const id of diff.collections[coll].deletes) {
          localOnlyPayloads.delete(`${coll}:${id}`);
        }
      }
      baseline = next;
      writeChain = writeChain
        .then(() => applyPlanDiff(paths, diff, handlers.onAttachmentTooLarge))
        .catch(handlers.onError);
      handlers.onLocalWrite?.(diff, next);
    },
    disconnect() {
      for (const unsubscribe of unsubs) unsubscribe();
    },
  };
}

/** Convenience path factory for the private per-user plan tree. */
export function userPlanPaths(uid: string): PlanSpacePaths {
  const root = doc(db, 'users', uid);
  return {
    root,
    collection: (key) => collection(root, key),
    item: (key, id) => doc(root, key, id),
  };
}
