import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { PlanState } from '@domain/entities/types';
import type { OverflowPlanStore } from './IndexedDbPlanStore';
import { LocalStoragePlanRepository } from './LocalStoragePlanRepository';
import { OVERFLOW_KEY, STORE_KEY } from './storeKey';

function createMemoryOverflowStore(available = true, failWrite = false): OverflowPlanStore {
  let stored: PlanState | null = null;
  return {
    isAvailable: () => available,
    read: vi.fn(async () => stored),
    write: vi.fn(async (state: PlanState) => {
      if (failWrite) return false;
      stored = state;
      return true;
    }),
    clear: vi.fn(async () => {
      stored = null;
    }),
  };
}

describe('LocalStoragePlanRepository', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('starts with an empty plan when storage is empty and persists it', () => {
    const repo = new LocalStoragePlanRepository(createMemoryOverflowStore(false));
    const state = repo.load();
    expect(state.vendors).toHaveLength(0);
    expect(state.tasks).toHaveLength(0);
    // the first load writes the blank plan back to storage
    expect(localStorage.getItem(STORE_KEY)).toBeTruthy();
  });

  it('round-trips a saved plan through migrate on load', () => {
    const repo = new LocalStoragePlanRepository(createMemoryOverflowStore(false));
    const seeded = repo.load();
    seeded.wedding.p1 = 'Zola';
    repo.save(seeded);

    const reloaded = new LocalStoragePlanRepository(createMemoryOverflowStore(false)).load();
    expect(reloaded.wedding.p1).toBe('Zola');
  });

  it('recovers with an empty plan when stored JSON is corrupt', () => {
    localStorage.setItem(STORE_KEY, '{not valid json');
    const state = new LocalStoragePlanRepository(createMemoryOverflowStore(false)).load();
    expect(state.vendors).toHaveLength(0);
    expect(state.tasks).toHaveLength(0);
  });

  it('spills over to IndexedDB on QuotaExceededError without dispatching quota-exceeded and restores via loadAsync', async () => {
    const overflow = createMemoryOverflowStore(true, false);
    const repo = new LocalStoragePlanRepository(overflow);
    const state = repo.load();
    state.wedding.p1 = 'Amara';

    const quotaEvents: Event[] = [];
    const onQuota = (e: Event) => quotaEvents.push(e);
    window.addEventListener('evermore:quota-exceeded', onQuota);

    try {
      const origSetItem = localStorage.setItem.bind(localStorage);
      vi.spyOn(localStorage, 'setItem').mockImplementation((key: string, value: string) => {
        if (key === STORE_KEY) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSetItem(key, value);
      });

      repo.save(state);
      await repo.flushPendingWrites();

      expect(quotaEvents).toHaveLength(0);
      expect(overflow.write).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(STORE_KEY)).toBeNull();
      expect(localStorage.getItem(OVERFLOW_KEY)).toBe('1');
      expect(repo.hasOverflowData()).toBe(true);

      // Sync load returns blank without overwriting the overflow marker; async load restores full plan
      const syncPlaceholder = repo.load();
      expect(syncPlaceholder.wedding.p1).toBe('');
      expect(localStorage.getItem(OVERFLOW_KEY)).toBe('1');

      const restored = await repo.loadAsync();
      expect(restored?.wedding.p1).toBe('Amara');
    } finally {
      window.removeEventListener('evermore:quota-exceeded', onQuota);
    }
  });

  it('dispatches quota-exceeded when both localStorage and overflow storage fail', async () => {
    const overflow = createMemoryOverflowStore(true, true);
    const repo = new LocalStoragePlanRepository(overflow);
    const state = repo.load();

    const quotaEvents: Event[] = [];
    const onQuota = (e: Event) => quotaEvents.push(e);
    window.addEventListener('evermore:quota-exceeded', onQuota);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const origSetItem = localStorage.setItem.bind(localStorage);
      vi.spyOn(localStorage, 'setItem').mockImplementation((key: string, value: string) => {
        if (key === STORE_KEY) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSetItem(key, value);
      });

      repo.save(state);
      await repo.flushPendingWrites();

      expect(quotaEvents).toHaveLength(1);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('evermore:quota-exceeded', onQuota);
    }
  });

  it('clears overflow flag and IndexedDB once a subsequent save fits in localStorage', async () => {
    const overflow = createMemoryOverflowStore(true, false);
    const repo = new LocalStoragePlanRepository(overflow);
    const state = repo.load();
    state.wedding.p1 = 'Julian';

    const origSetItem = localStorage.setItem.bind(localStorage);
    const setSpy = vi
      .spyOn(localStorage, 'setItem')
      .mockImplementation((key: string, value: string) => {
        if (key === STORE_KEY) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return origSetItem(key, value);
      });

    repo.save(state);
    await repo.flushPendingWrites();
    expect(localStorage.getItem(OVERFLOW_KEY)).toBe('1');

    setSpy.mockRestore();
    state.wedding.p2 = 'Amara';
    repo.save(state);
    await repo.flushPendingWrites();

    expect(localStorage.getItem(OVERFLOW_KEY)).toBeNull();
    expect(localStorage.getItem(STORE_KEY)).toBeTruthy();
    expect(overflow.clear).toHaveBeenCalled();
  });
});
