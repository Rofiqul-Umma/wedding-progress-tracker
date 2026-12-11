import { describe, it, expect } from 'vitest';
import type { PlanState, ShoppingItem } from '@domain/entities/types';
import { TASK_STAGES, taskStage } from '@domain/value-objects/taskStage';
import { insertInto, removeFrom } from './_collection';
import { addVendor, updateVendor, deleteVendor, insertVendor } from './vendors';
import {
  addBudgetItem,
  updateBudgetItem,
  deleteBudgetItem,
  insertBudgetItem,
  toggleBudgetPaid,
} from './budget';
import {
  addTask,
  updateTask,
  deleteTask,
  insertTask,
  setTaskStage,
  toggleTaskChecklistItem,
  toggleTaskDone,
} from './tasks';
import {
  addSeserahan,
  deleteSeserahan,
  cycleSeserahanStatus,
  toggleSeserahanContent,
  setSeserahanContents,
} from './seserahan';
import {
  addShopping,
  updateShopping,
  deleteShopping,
  insertShopping,
  cycleShoppingStatus,
  applyShoppingStatusChange,
  prepareShoppingStatusChange,
  sortShoppingItems,
} from './shopping';
import { addContact, deleteContact } from './contacts';
import {
  addGuest,
  updateGuest,
  deleteGuest,
  insertGuest,
  cycleGuestRsvp,
} from './guests';

function base(): PlanState {
  return {
    settings: { currency: 'USD', lang: 'en' },
    wedding: { p1: 'A', p2: 'B', date: '', venue: '', budget: 0, avatar1: '', avatar2: '' },
    vendors: [],
    budget: [],
    tasks: [],
    seserahan: [],
    shopping: [],
    contacts: [],
    guests: [],
    notes: [],
  };
}

function shopInput(over: Partial<Omit<ShoppingItem, 'id'>> = {}): Omit<ShoppingItem, 'id'> {
  return {
    name: 'Item',
    category: '',
    store: '',
    price: 0,
    qty: 1,
    status: 'toBuy',
    url: '',
    image: '',
    notes: '',
    ...over,
  };
}

describe('_collection helpers', () => {
  it('removeFrom returns the removed item and its index', () => {
    const r = removeFrom([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'b');
    expect(r.removed).toEqual({ id: 'b' });
    expect(r.index).toBe(1);
    expect(r.list).toEqual([{ id: 'a' }, { id: 'c' }]);
  });
  it('removeFrom reports a miss with index -1', () => {
    const r = removeFrom([{ id: 'a' }], 'zzz');
    expect(r.removed).toBeNull();
    expect(r.index).toBe(-1);
  });
  it('insertInto restores an item at its original index (clamped)', () => {
    expect(insertInto(['a', 'c'], 'b', 1)).toEqual(['a', 'b', 'c']);
    expect(insertInto(['a'], 'z', 99)).toEqual(['a', 'z']);
  });
});

describe('vendor use cases', () => {
  it('adds a vendor with a generated id', () => {
    const s = addVendor(base(), {
      name: 'Ivy Barn',
      category: 'Venue',
      contact: '',
      phone: '',
      social: '',
      cost: 100,
      items: [],
      status: 'inquiry',
      notes: '',
    });
    expect(s.vendors).toHaveLength(1);
    expect(s.vendors[0].id).toBeTruthy();
    expect(s.vendors[0].name).toBe('Ivy Barn');
  });

  it('updates a vendor by id without touching others', () => {
    let s = addVendor(base(), {
      name: 'A',
      category: 'Venue',
      contact: '',
      phone: '',
      social: '',
      cost: 0,
      items: [],
      status: 'inquiry',
      notes: '',
    });
    const id = s.vendors[0].id;
    s = updateVendor(s, id, { status: 'booked', cost: 500 });
    expect(s.vendors[0].status).toBe('booked');
    expect(s.vendors[0].cost).toBe(500);
    expect(s.vendors[0].name).toBe('A');
  });

  it('deletes then restores a vendor at its original index (undo)', () => {
    let s = base();
    for (const name of ['A', 'B', 'C']) {
      s = addVendor(s, {
        name,
        category: '',
        contact: '',
        phone: '',
        social: '',
        cost: 0,
        items: [],
        status: 'inquiry',
        notes: '',
      });
    }
    const target = s.vendors[1];
    const r = deleteVendor(s, target.id);
    expect(r.removed).toEqual(target);
    expect(r.index).toBe(1);
    expect(r.state.vendors.map((v) => v.name)).toEqual(['A', 'C']);

    const restored = insertVendor(r.state, r.removed!, r.index);
    expect(restored.vendors.map((v) => v.name)).toEqual(['A', 'B', 'C']);
  });
});

describe('budget use cases', () => {
  it('adds, updates, and toggles paid', () => {
    let s = addBudgetItem(base(), {
      category: 'Cake',
      item: 'Cake',
      estimated: 900,
      actual: 800,
      paid: false,
    });
    const id = s.budget[0].id;
    s = updateBudgetItem(s, id, { actual: 850 });
    expect(s.budget[0].actual).toBe(850);
    s = toggleBudgetPaid(s, id);
    expect(s.budget[0].paid).toBe(true);
    s = toggleBudgetPaid(s, id);
    expect(s.budget[0].paid).toBe(false);
  });

  it('deletes then restores a budget item (undo)', () => {
    let s = base();
    for (const it of ['x', 'y']) {
      s = addBudgetItem(s, {
        category: '',
        item: it,
        estimated: 0,
        actual: 0,
        paid: false,
      });
    }
    const target = s.budget[0];
    const r = deleteBudgetItem(s, target.id);
    expect(r.state.budget.map((b) => b.item)).toEqual(['y']);
    const restored = insertBudgetItem(r.state, r.removed!, r.index);
    expect(restored.budget.map((b) => b.item)).toEqual(['x', 'y']);
  });
});

describe('task use cases', () => {
  it('adds a task with done:false and the provided created time', () => {
    const s = addTask(base(), { title: 'T', due: '', cat: 'Cat' }, '09:05 AM');
    expect(s.tasks[0].done).toBe(false);
    expect(s.tasks[0].created).toBe('09:05 AM');
    expect(s.tasks[0].id).toBeTruthy();
  });

  it.each(TASK_STAGES)('creates a task directly in %s', (stage) => {
    const state = addTask(base(), { title: 'Cake', due: '', cat: 'Catering' }, '09:00 AM', stage);
    expect(taskStage(state.tasks[0])).toBe(stage);
    expect(state.tasks[0].done).toBe(stage === 'done');
  });

  it('toggles done state', () => {
    let s = addTask(base(), { title: 'T', due: '', cat: '' }, '09:00 AM');
    const id = s.tasks[0].id;
    s = setTaskStage(s, id, 'inProgress');
    s = toggleTaskDone(s, id);
    expect(taskStage(s.tasks[0])).toBe('done');
    expect(s.tasks[0]).not.toHaveProperty('inProgress');
    s = toggleTaskDone(s, id);
    expect(taskStage(s.tasks[0])).toBe('todo');
  });

  it.each(TASK_STAGES)('moves a task from %s to any stage without altering its details', (source) => {
    const initial = addTask(base(), { title: 'Cake', due: '2026-12-15', cat: 'Catering' }, '09:00 AM');
    const id = initial.tasks[0].id;
    expect(taskStage(initial.tasks[0])).toBe('todo');
    const state = setTaskStage(initial, id, source);

    for (const destination of TASK_STAGES) {
      const next = setTaskStage(state, id, destination);
      expect(taskStage(next.tasks[0])).toBe(destination);
      expect(next.tasks[0]).toMatchObject({ id, title: 'Cake', due: '2026-12-15', cat: 'Catering', done: destination === 'done' });
      if (destination !== 'inProgress') expect(next.tasks[0]).not.toHaveProperty('inProgress');
      if (destination === source) expect(next).toBe(state);
    }

    expect(setTaskStage(state, 'missing-task', 'done')).toBe(state);
    expect(taskStage(state.tasks[0])).toBe(source);
  });

  it('toggles a checklist item inside a task description', () => {
    const initial = addTask(
      base(),
      { title: 'Pack', due: '', cat: '', description: '- [ ] Rings\n- [x] Vows' },
      '09:00 AM',
    );
    const id = initial.tasks[0].id;
    const toggled = toggleTaskChecklistItem(initial, id, 0);
    expect(toggled.tasks[0].description).toBe('- [x] Rings\n- [x] Vows');

    expect(toggleTaskChecklistItem(toggled, 'missing', 0)).toBe(toggled);
    expect(toggleTaskChecklistItem(toggled, id, 5)).toBe(toggled);
  });

  it('updates and restores a task (undo)', () => {
    let s = addTask(base(), { title: 'Keep', due: '', cat: '' }, '09:00 AM');
    s = addTask(s, { title: 'Drop', due: '', cat: '' }, '10:00 AM');
    const target = s.tasks[1];
    s = updateTask(s, s.tasks[0].id, { title: 'Kept' });
    expect(s.tasks[0].title).toBe('Kept');

    const r = deleteTask(s, target.id);
    expect(r.state.tasks.map((t) => t.title)).toEqual(['Kept']);
    const restored = insertTask(r.state, r.removed!, r.index);
    expect(restored.tasks.map((t) => t.title)).toEqual(['Kept', 'Drop']);
  });
});

describe('seserahan use cases', () => {
  it('adds and cycles status through the lifecycle', () => {
    let s = addSeserahan(base(), {
      name: 'Kebaya',
      category: 'Busana',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    const id = s.seserahan[0].id;
    s = cycleSeserahanStatus(s, id);
    expect(s.seserahan[0].status).toBe('onProgress');
    s = cycleSeserahanStatus(s, id);
    expect(s.seserahan[0].status).toBe('finished');
    s = cycleSeserahanStatus(s, id);
    expect(s.seserahan[0].status).toBe('pending');
  });

  it('deletes and reports the removed item', () => {
    const s = addSeserahan(base(), {
      name: 'X',
      category: '',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [],
      url: '',
      image: '',
      notes: '',
    });
    const r = deleteSeserahan(s, s.seserahan[0].id);
    expect(r.removed?.name).toBe('X');
    expect(r.state.seserahan).toHaveLength(0);
  });

  it('ticks one bundle item and leaves its siblings alone', () => {
    let s = addSeserahan(base(), {
      name: 'Alat sholat',
      category: 'Ibadah',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [
        { id: 'c1', name: 'Mukena', qty: 1, done: false },
        { id: 'c2', name: 'Sajadah', qty: 1, done: false },
      ],
      url: '',
      image: '',
      notes: '',
    });
    const id = s.seserahan[0].id;

    s = toggleSeserahanContent(s, id, 'c1');
    expect(s.seserahan[0].contents.map((c) => c.done)).toEqual([true, false]);

    s = toggleSeserahanContent(s, id, 'c1');
    expect(s.seserahan[0].contents.map((c) => c.done)).toEqual([false, false]);
  });

  it('does not cycle the status of a bundle', () => {
    let s = addSeserahan(base(), {
      name: 'Alat sholat',
      category: 'Ibadah',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [{ id: 'c1', name: 'Mukena', qty: 1, done: false }],
      url: '',
      image: '',
      notes: '',
    });
    s = cycleSeserahanStatus(s, s.seserahan[0].id);
    expect(s.seserahan[0].status).toBe('pending');
  });

  it('replaces bundle contents wholesale', () => {
    let s = addSeserahan(base(), {
      name: 'Alat sholat',
      category: '',
      qty: 1,
      cost: 0,
      status: 'pending',
      contents: [{ id: 'c1', name: 'Mukena', qty: 1, done: true }],
      url: '',
      image: '',
      notes: '',
    });
    s = setSeserahanContents(s, s.seserahan[0].id, [
      { id: 'c2', name: 'Sajadah', qty: 2, done: false },
    ]);
    expect(s.seserahan[0].contents).toEqual([
      { id: 'c2', name: 'Sajadah', qty: 2, done: false },
    ]);
  });
});

describe('shopping use cases', () => {
  it('adds a shopping item with a generated id', () => {
    const s = addShopping(base(), shopInput({ name: 'String lights' }));
    expect(s.shopping).toHaveLength(1);
    expect(s.shopping[0].id).toBeTruthy();
    expect(s.shopping[0].name).toBe('String lights');
    expect(s.shopping[0].status).toBe('toBuy');
  });

  it('updates an item by id without touching others', () => {
    let s = addShopping(base(), shopInput({ name: 'A' }));
    s = addShopping(s, shopInput({ name: 'B' }));
    const id = s.shopping[0].id;
    s = updateShopping(s, id, { price: 250, store: 'Etsy' });
    expect(s.shopping[0].price).toBe(250);
    expect(s.shopping[0].store).toBe('Etsy');
    expect(s.shopping[1].name).toBe('B');
  });

  it('cycles status through the three-stage lifecycle and wraps', () => {
    let s = addShopping(base(), shopInput());
    const id = s.shopping[0].id;
    s = cycleShoppingStatus(s, id);
    expect(s.shopping[0].status).toBe('ordered');
    s = cycleShoppingStatus(s, id);
    expect(s.shopping[0].status).toBe('purchased');
    s = cycleShoppingStatus(s, id);
    expect(s.shopping[0].status).toBe('toBuy');
  });

  it('sets an explicit status and only undoes the matching change, preserving other edits', () => {
    const state = addShopping(base(), shopInput({ name: 'Place cards' }));
    const { id } = state.shopping[0];
    const change = prepareShoppingStatusChange(state, id, 'purchased', 1000)!;
    const undo = { id, before: change.after, after: change.before };
    const purchased = applyShoppingStatusChange(state, change);
    expect(purchased.shopping[0]).toMatchObject({ status: 'purchased', statusUpdatedAt: 1000 });
    expect(prepareShoppingStatusChange(purchased, id, 'purchased')).toBeNull();

    const edited = updateShopping(purchased, id, { notes: 'Ask about paper stock.' });
    const restored = applyShoppingStatusChange(edited, undo);
    expect(restored.shopping[0]).toMatchObject({ status: 'toBuy', notes: 'Ask about paper stock.' });
    expect(restored.shopping[0].statusUpdatedAt).toBeUndefined();
    expect('statusUpdatedAt' in restored.shopping[0]).toBe(false);

    const reordered = updateShopping(purchased, id, { status: 'ordered' }, 2000);
    const laterPurchase = updateShopping(reordered, id, { status: 'purchased' }, 3000);
    expect(applyShoppingStatusChange(laterPurchase, undo)).toBe(laterPurchase);
    const removed = deleteShopping(purchased, id).state;
    expect(applyShoppingStatusChange(removed, undo)).toBe(removed);
  });

  it('deletes then restores an item at its original index (undo)', () => {
    let s = base();
    for (const name of ['A', 'B', 'C']) {
      s = addShopping(s, shopInput({ name }));
    }
    const target = s.shopping[1];
    const r = deleteShopping(s, target.id);
    expect(r.removed).toEqual(target);
    expect(r.index).toBe(1);
    expect(r.state.shopping.map((i) => i.name)).toEqual(['A', 'C']);

    const restored = insertShopping(r.state, r.removed!, r.index);
    expect(restored.shopping.map((i) => i.name)).toEqual(['A', 'B', 'C']);
  });

  it('stamps statusUpdatedAt on status changes and sorts with last changed first by default', () => {
    let s = base();
    s = addShopping(s, shopInput({ name: 'Zebra veil', price: 100, qty: 1 }));
    s = addShopping(s, shopInput({ name: 'Alpha candles', price: 20, qty: 2 }));
    s = addShopping(s, shopInput({ name: 'Mid bouquet', price: 75, qty: 1 }));

    const [z, a, m] = s.shopping;
    s = cycleShoppingStatus(s, a.id, 1000);
    s = cycleShoppingStatus(s, m.id, 1000);
    s = updateShopping(s, z.id, { status: 'ordered' }, 1000);

    // Most recently changed status (Zebra veil) appears first at index 0.
    expect(sortShoppingItems(s.shopping, 'status-recent').map((i) => i.name)).toEqual([
      'Zebra veil',
      'Mid bouquet',
      'Alpha candles',
    ]);
    expect(sortShoppingItems(s.shopping, 'name-asc').map((i) => i.name)).toEqual([
      'Alpha candles',
      'Mid bouquet',
      'Zebra veil',
    ]);
    expect(sortShoppingItems(s.shopping, 'name-desc').map((i) => i.name)).toEqual([
      'Zebra veil',
      'Mid bouquet',
      'Alpha candles',
    ]);
    // Line totals: Alpha candles = 40, Mid bouquet = 75, Zebra veil = 100.
    expect(sortShoppingItems(s.shopping, 'price-asc').map((i) => i.name)).toEqual([
      'Alpha candles',
      'Mid bouquet',
      'Zebra veil',
    ]);
    expect(sortShoppingItems(s.shopping, 'price-desc').map((i) => i.name)).toEqual([
      'Zebra veil',
      'Mid bouquet',
      'Alpha candles',
    ]);
  });
});

describe('contact use cases', () => {
  it('adds and deletes a contact', () => {
    const s = addContact(base(), {
      name: 'Renee',
      role: 'Coordinator',
      phone: '',
      social: '',
      notes: '',
    });
    expect(s.contacts[0].name).toBe('Renee');
    const r = deleteContact(s, s.contacts[0].id);
    expect(r.removed?.name).toBe('Renee');
    expect(r.state.contacts).toHaveLength(0);
  });
});

describe('guest use cases', () => {
  it('adds, updates, and cycles RSVP of a guest', () => {
    let s = addGuest(base(), {
      name: 'Sofia Rossi',
      category: 'Keluarga',
      rsvp: 'declined',
      pax: 2,
      table: 'Table 1',
      phone: '12345',
      dietary: 'Vegetarian',
      notes: 'VIP table',
    });
    expect(s.guests).toHaveLength(1);
    expect(s.guests[0].name).toBe('Sofia Rossi');
    expect(s.guests[0].pax).toBe(2);

    s = updateGuest(s, s.guests[0].id, { pax: 3 });
    expect(s.guests[0].pax).toBe(3);

    // declined -> attending -> declined
    s = cycleGuestRsvp(s, s.guests[0].id);
    expect(s.guests[0].rsvp).toBe('attending');
    s = cycleGuestRsvp(s, s.guests[0].id);
    expect(s.guests[0].rsvp).toBe('declined');
  });

  it('deletes then restores a guest at original index (undo)', () => {
    let s = base();
    for (const name of ['Guest 1', 'Guest 2', 'Guest 3']) {
      s = addGuest(s, {
        name,
        category: 'Teman',
        rsvp: 'attending',
        pax: 1,
        table: '',
        phone: '',
        dietary: '',
        notes: '',
      });
    }
    const target = s.guests[1];
    const r = deleteGuest(s, target.id);
    expect(r.removed?.name).toBe('Guest 2');
    expect(r.index).toBe(1);
    expect(r.state.guests.map((g) => g.name)).toEqual(['Guest 1', 'Guest 3']);

    const restored = insertGuest(r.state, r.removed!, r.index);
    expect(restored.guests.map((g) => g.name)).toEqual(['Guest 1', 'Guest 2', 'Guest 3']);
  });
});
