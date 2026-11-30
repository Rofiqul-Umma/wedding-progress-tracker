import type { PlanState } from '@domain/entities/types';
import { migrate } from './migrate';
import { STORE_KEY } from './storeKey';

const DB_NAME = 'evermore.storage';
const DB_VERSION = 1;
const STORE_NAME = 'plans';

export interface OverflowPlanStore {
  isAvailable(): boolean;
  read(): Promise<PlanState | null>;
  write(state: PlanState): Promise<boolean>;
  clear(): Promise<void>;
}

interface StoredPlanRecord {
  version: number;
  updatedAt: number;
  state: unknown;
}

/**
 * IndexedDB fallback store for plans that exceed the ~5 MB localStorage quota
 * (typically due to inline photos or file attachments). Never throws.
 */
export class IndexedDbPlanStore implements OverflowPlanStore {
  isAvailable(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!this.isAvailable()) {
        reject(new Error('indexeddb-unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('indexeddb-open-failed'));
    });
  }

  async read(): Promise<PlanState | null> {
    if (!this.isAvailable()) return null;
    let db: IDBDatabase | null = null;
    try {
      db = await this.openDb();
      const record = await new Promise<unknown>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STORE_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('indexeddb-read-failed'));
      });
      if (!record || typeof record !== 'object' || !('state' in record)) {
        return null;
      }
      const { state } = record as StoredPlanRecord;
      if (!state || typeof state !== 'object') return null;
      return migrate(state);
    } catch {
      return null;
    } finally {
      db?.close();
    }
  }

  async write(state: PlanState): Promise<boolean> {
    if (!this.isAvailable()) return false;
    let db: IDBDatabase | null = null;
    try {
      db = await this.openDb();
      const record: StoredPlanRecord = {
        version: 1,
        updatedAt: Date.now(),
        state,
      };
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(record, STORE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('indexeddb-write-failed'));
        tx.onabort = () => reject(tx.error ?? new Error('indexeddb-write-aborted'));
      });
      return true;
    } catch {
      return false;
    } finally {
      db?.close();
    }
  }

  async clear(): Promise<void> {
    if (!this.isAvailable()) return;
    let db: IDBDatabase | null = null;
    try {
      db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(STORE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('indexeddb-clear-failed'));
        tx.onabort = () => reject(tx.error ?? new Error('indexeddb-clear-aborted'));
      });
    } catch {
      /* ignore unavailable/blocked IndexedDB */
    } finally {
      db?.close();
    }
  }
}

export const indexedDbPlanStore = new IndexedDbPlanStore();
