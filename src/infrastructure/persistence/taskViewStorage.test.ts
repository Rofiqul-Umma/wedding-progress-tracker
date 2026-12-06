import { beforeEach, describe, expect, it } from 'vitest';
import {
  loadTaskOverviewExpanded,
  loadTaskView,
  saveTaskOverviewExpanded,
  saveTaskView,
} from './taskViewStorage';

describe('taskViewStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to list view and validates persisted values safely', () => {
    expect(loadTaskView()).toBe('list');
    saveTaskView('board');
    expect(loadTaskView()).toBe('board');
    saveTaskView('timeline');
    expect(loadTaskView()).toBe('timeline');

    localStorage.setItem('evermore.tasks.view', 'invalid-view');
    expect(loadTaskView()).toBe('list');
  });

  it('persists overview expanded/collapsed state safely', () => {
    expect(loadTaskOverviewExpanded()).toBe(false);
    saveTaskOverviewExpanded(false);
    expect(loadTaskOverviewExpanded()).toBe(false);
    saveTaskOverviewExpanded(true);
    expect(loadTaskOverviewExpanded()).toBe(true);
  });

  it('starts the compact overview collapsed and stores its preference separately', () => {
    expect(loadTaskOverviewExpanded(true)).toBe(false);
    saveTaskOverviewExpanded(false);
    saveTaskOverviewExpanded(true, true);
    expect(loadTaskOverviewExpanded()).toBe(false);
    expect(loadTaskOverviewExpanded(true)).toBe(true);
  });
});
