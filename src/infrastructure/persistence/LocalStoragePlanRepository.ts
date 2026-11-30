import type { PlanState } from '@domain/entities/types';
import type { PlanRepository } from '@domain/repositories/PlanRepository';
import { indexedDbPlanStore, type OverflowPlanStore } from './IndexedDbPlanStore';
import { OVERFLOW_KEY, STORE_KEY } from './storeKey';
import { migrate } from './migrate';

const OVERFLOW_FASTPATH_CHARS = 3_500_000;

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: unknown; code?: unknown };
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

/**
 * PlanRepository backed by the browser's localStorage with automatic IndexedDB
 * overflow when the ~5 MB localStorage quota is exceeded.
 */
export class LocalStoragePlanRepository implements PlanRepository {
  private saveSeq = 0;
  private idbQueue: Promise<void> = Promise.resolve();

  constructor(private readonly overflow: OverflowPlanStore = indexedDbPlanStore) {}

  hasOverflowData(): boolean {
    if (!this.overflow.isAvailable()) return false;
    try {
      return localStorage.getItem(OVERFLOW_KEY) === '1';
    } catch {
      return false;
    }
  }

  load(): PlanState {
    if (this.hasOverflowData()) {
      // Overflow data lives in IndexedDB and hydrates asynchronously in PlanStore.
      // Return a blank state without saving so we do not clobber the overflow flag.
      return migrate({});
    }
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return migrate(JSON.parse(raw));
    } catch {
      /* fall through to an empty plan */
    }
    // First run (or unreadable storage): start with a blank plan. The sample
    // data is opt-in via Settings → "Load sample plan".
    const s = migrate({});
    this.save(s);
    return s;
  }

  async loadAsync(): Promise<PlanState | null> {
    if (!this.hasOverflowData()) return null;
    const loaded = await this.overflow.read();
    return loaded ? migrate(loaded) : null;
  }

  save(state: PlanState): void {
    const seq = ++this.saveSeq;
    let serialized: string;
    try {
      serialized = JSON.stringify(state);
    } catch {
      return;
    }

    const skipLocal =
      this.hasOverflowData() && serialized.length > OVERFLOW_FASTPATH_CHARS;

    if (!skipLocal) {
      try {
        localStorage.setItem(STORE_KEY, serialized);
        try {
          if (localStorage.getItem(OVERFLOW_KEY) !== null) {
            localStorage.removeItem(OVERFLOW_KEY);
          }
        } catch {
          /* ignore restricted storage */
        }
        if (this.overflow.isAvailable()) {
          this.idbQueue = this.idbQueue.then(async () => {
            if (seq !== this.saveSeq) return;
            await this.overflow.clear();
          });
        }
        return;
      } catch (e) {
        if (!isQuotaError(e)) {
          /* storage unavailable — ignore */
          return;
        }
      }
    }

    if (!this.overflow.isAvailable()) {
      this.notifyQuotaExceeded();
      return;
    }

    this.idbQueue = this.idbQueue.then(async () => {
      if (seq !== this.saveSeq) return;
      const ok = await this.overflow.write(state);
      if (seq !== this.saveSeq) return;
      if (ok) {
        try {
          localStorage.removeItem(STORE_KEY);
          localStorage.setItem(OVERFLOW_KEY, '1');
        } catch {
          /* IndexedDB succeeded; ignore localStorage flag write failure */
        }
      } else {
        this.notifyQuotaExceeded();
      }
    });
  }

  clear(): void {
    const seq = ++this.saveSeq;
    try {
      localStorage.removeItem(STORE_KEY);
      localStorage.removeItem(OVERFLOW_KEY);
    } catch {
      /* ignore restricted storage environments */
    }
    if (this.overflow.isAvailable()) {
      this.idbQueue = this.idbQueue.then(async () => {
        if (seq !== this.saveSeq) return;
        await this.overflow.clear();
      });
    }
  }

  flushPendingWrites(): Promise<void> {
    return this.idbQueue;
  }

  private notifyQuotaExceeded(): void {
    console.warn(
      'Evermore: localStorage quota exceeded — recent changes were not saved. ' +
        'Try removing large image/file attachments.',
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('evermore:quota-exceeded'));
    }
  }
}

export const planRepository = new LocalStoragePlanRepository();
