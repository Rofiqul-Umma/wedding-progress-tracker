import { describe, it, expect } from 'vitest';
import { migrate } from './migrate';
import { taskStage } from '@domain/value-objects/taskStage';

describe('migrate', () => {
  it('fills defaults for a completely empty input', () => {
    const s = migrate(undefined);
    expect(s.settings).toEqual({ currency: 'USD', lang: 'en' });
    expect(s.wedding).toEqual({
      p1: '',
      p2: '',
      date: '',
      venue: '',
      budget: 0,
      avatar1: '',
      avatar2: '',
    });
    expect(s.vendors).toEqual([]);
    expect(s.budget).toEqual([]);
    expect(s.tasks).toEqual([]);
    expect(s.seserahan).toEqual([]);
    expect(s.shopping).toEqual([]);
    expect(s.contacts).toEqual([]);
    expect(s.guests).toEqual([]);
    expect(s.notes).toEqual([]);
  });

  it('never throws on garbage input', () => {
    expect(() => migrate('not an object')).not.toThrow();
    expect(() => migrate(42)).not.toThrow();
    expect(() => migrate(null)).not.toThrow();
    expect(migrate('x').vendors).toEqual([]);
  });

  it('defaults language to en unless explicitly id', () => {
    expect(migrate({ settings: { lang: 'id' } }).settings.lang).toBe('id');
    expect(migrate({ settings: { lang: 'fr' } }).settings.lang).toBe('en');
    expect(migrate({ settings: {} }).settings.lang).toBe('en');
  });

  it('supplies a missing seserahan collection (legacy backups)', () => {
    const legacy = {
      wedding: { p1: 'A', p2: 'B', date: '', venue: '', budget: 1000 },
      vendors: [],
      budget: [],
      tasks: [],
      contacts: [],
      // no seserahan, no settings
    };
    const s = migrate(legacy);
    expect(s.seserahan).toEqual([]);
    expect(s.settings).toEqual({ currency: 'USD', lang: 'en' });
  });

  it('backfills seserahan bundle contents on legacy items', () => {
    const s = migrate({
      seserahan: [{ id: 'a', name: 'Kebaya', status: 'pending' }],
    });
    expect(s.seserahan[0].contents).toEqual([]);
  });

  it('sanitizes seserahan bundle contents', () => {
    const s = migrate({
      seserahan: [
        {
          id: 'a',
          name: 'Alat sholat',
          status: 'pending',
          contents: [
            { id: 'c1', name: 'Mukena', qty: 0, done: true },
            { name: 'Sajadah', qty: 3 },
            { name: '   ' },
            'nonsense',
          ],
        },
      ],
    });
    const contents = s.seserahan[0].contents;
    expect(contents).toHaveLength(2);
    expect(contents[0]).toEqual({ id: 'c1', name: 'Mukena', qty: 1, done: true });
    expect(contents[1].id).toBeTruthy();
    expect(contents[1]).toMatchObject({ name: 'Sajadah', qty: 3, done: false });
  });

  it('replaces non-array seserahan contents with an empty list', () => {
    const s = migrate({
      seserahan: [{ id: 'a', name: 'X', status: 'pending', contents: 'Mukena, sajadah' }],
    });
    expect(s.seserahan[0].contents).toEqual([]);
  });

  it('backfills vendor line items on legacy vendors', () => {
    const s = migrate({
      vendors: [{ id: 'a', name: 'Ivy Barn', cost: 14500, status: 'paid' }],
    });
    expect(s.vendors[0].items).toEqual([]);
  });

  it('sanitizes vendor line items', () => {
    const s = migrate({
      vendors: [
        {
          id: 'a',
          name: 'Copper Spoon',
          cost: 9600,
          status: 'inquiry',
          items: [
            { id: 'i1', name: 'Dinner', qty: 0, price: 105 },
            { name: 'Staff', qty: 4, price: -300 },
            { name: '   ', qty: 1, price: 10 },
            'nonsense',
          ],
        },
      ],
    });
    const items = s.vendors[0].items;
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({ id: 'i1', name: 'Dinner', qty: 1, price: 105 });
    expect(items[1].id).toBeTruthy();
    expect(items[1]).toMatchObject({ name: 'Staff', qty: 4, price: 0 });
  });

  it('replaces non-array vendor line items with an empty list', () => {
    const s = migrate({
      vendors: [{ id: 'a', name: 'X', cost: 0, status: 'inquiry', items: 'dinner, staff' }],
    });
    expect(s.vendors[0].items).toEqual([]);
  });

  it('coerces wedding fields to their expected types', () => {
    const s = migrate({
      wedding: { p1: 'A', p2: 5, date: null, venue: undefined, budget: '42000' },
    });
    expect(s.wedding.p1).toBe('A');
    expect(s.wedding.p2).toBe('');
    expect(s.wedding.date).toBe('');
    expect(s.wedding.venue).toBe('');
    expect(s.wedding.budget).toBe(42000);
  });

  it('carries cartoon avatars and coerces bad ones to empty', () => {
    const s = migrate({
      wedding: { p1: 'A', avatar1: 'bun:lime', avatar2: { nope: true } },
    });
    expect(s.wedding.avatar1).toBe('bun:lime');
    expect(s.wedding.avatar2).toBe('');
    // A legacy plan predating avatars has neither key.
    const legacy = migrate({ wedding: { p1: 'A', p2: 'B', budget: 10 } });
    expect(legacy.wedding.avatar1).toBe('');
    expect(legacy.wedding.avatar2).toBe('');
  });

  it('replaces a non-array collection with an empty array', () => {
    const s = migrate({ wedding: {}, vendors: 'nope' });
    expect(s.vendors).toEqual([]);
  });

  it('preserves a valid currency', () => {
    expect(migrate({ settings: { currency: 'IDR' } }).settings.currency).toBe('IDR');
  });

  it('supplies a missing or garbage shopping collection', () => {
    expect(migrate({ wedding: {} }).shopping).toEqual([]);
    expect(migrate({ wedding: {}, shopping: 'nope' }).shopping).toEqual([]);
  });

  it('carries a legacy vendor email forward as social', () => {
    const s = migrate({
      wedding: {},
      vendors: [
        { id: 'v1', name: 'Ivy', category: 'Venue', contact: '', phone: '', email: 'ivy@ex.com', cost: 0, status: 'inquiry', notes: '' },
      ],
    });
    expect(s.vendors[0].social).toBe('ivy@ex.com');
  });

  it('prefers an existing social over a legacy email', () => {
    const s = migrate({
      wedding: {},
      vendors: [
        { id: 'v1', name: 'Ivy', category: 'Venue', contact: '', phone: '', social: 'instagram.com/ivy', email: 'ivy@ex.com', cost: 0, status: 'inquiry', notes: '' },
      ],
    });
    expect(s.vendors[0].social).toBe('instagram.com/ivy');
  });

  it('carries a legacy contact email forward as social', () => {
    const s = migrate({
      wedding: {},
      contacts: [
        { id: 'c1', name: 'Renee', role: '', phone: '', email: 'renee@ex.com', notes: '' },
      ],
    });
    expect(s.contacts[0].social).toBe('renee@ex.com');
  });

  it('preserves a vendor down-payment amount', () => {
    const s = migrate({
      wedding: {},
      vendors: [
        { id: 'v1', name: 'Ivy', category: 'Venue', contact: '', phone: '', social: '', cost: 1000, status: 'deposit', deposit: 250, notes: '' },
      ],
    });
    expect(s.vendors[0].deposit).toBe(250);
    expect(s.vendors[0].status).toBe('deposit');
  });

  it('round-trips a task url and attachment', () => {
    const attachment = { name: 'quote.pdf', type: 'application/pdf', data: 'data:application/pdf;base64,AA==' };
    const s = migrate({
      wedding: {},
      tasks: [
        { id: 't1', title: 'Order bands', done: false, created: '', due: '', cat: '', url: 'https://ex.com', attachment },
      ],
    });
    expect(s.tasks[0].url).toBe('https://ex.com');
    expect(s.tasks[0].attachment).toEqual(attachment);
  });

  it('keeps a chosen icon on every entity that can carry one', () => {
    const s = migrate({
      vendors: [{ id: 'v1', name: 'Ivy', icon: 'church' }],
      tasks: [{ id: 't1', title: 'Bands', icon: 'music_note' }],
      seserahan: [{ id: 'e1', name: 'Tray', icon: 'card_giftcard' }],
      shopping: [{ id: 's1', name: 'Lights', icon: 'lightbulb' }],
    });
    expect(s.vendors[0].icon).toBe('church');
    expect(s.tasks[0].icon).toBe('music_note');
    expect(s.seserahan[0].icon).toBe('card_giftcard');
    expect(s.shopping[0].icon).toBe('lightbulb');
  });

  it('coerces a non-string icon to empty, so it falls back to the category', () => {
    const s = migrate({
      vendors: [{ id: 'v1', name: 'Ivy', icon: 42 }],
      tasks: [{ id: 't1', title: 'Bands', icon: { name: 'x' } }],
      seserahan: [{ id: 'e1', name: 'Tray' }],
      shopping: [{ id: 's1', name: 'Lights', icon: null }],
    });
    expect(s.vendors[0].icon).toBe('');
    expect(s.tasks[0].icon).toBe('');
    expect(s.seserahan[0].icon).toBe('');
    expect(s.shopping[0].icon).toBe('');
  });

  it('supplies and sanitizes guests collection', () => {
    const s = migrate({
      guests: [
        {
          id: 'g1',
          name: 'Sofia',
          category: 'Keluarga',
          rsvp: 'attending',
          pax: 2,
          table: 'Table 1',
        },
        {
          id: 'g2',
          name: 'Marcus',
          rsvp: 'invalid_status',
          pax: -5,
        },
      ],
    });
    expect(s.guests).toHaveLength(2);
    expect(s.guests[0].rsvp).toBe('attending');
    expect(s.guests[0].pax).toBe(2);
    expect(s.guests[0].side).toBe('both');
    expect(s.guests[1].rsvp).toBe('declined');
    expect(s.guests[1].pax).toBe(1);
    expect(s.guests[1].category).toBe('');
    expect(s.guests[1].table).toBe('');
    expect(s.guests[1].side).toBe('both');
  });

  it('preserves valid guest side (p1 / p2) and defaults invalid side to both', () => {
    const s = migrate({
      guests: [
        { id: 'g1', name: 'A', side: 'p1', invitationType: 'physical' },
        { id: 'g2', name: 'B', side: 'p2', invitationType: 'digital' },
        { id: 'g3', name: 'C', side: 'invalid', invitationType: 'other' },
      ],
    });
    expect(s.guests.map((g) => g.side)).toEqual(['p1', 'p2', 'both']);
    expect(s.guests.map((g) => g.invitationType)).toEqual([
      'physical',
      'digital',
      'digital',
    ]);
  });

  it('preserves guest contributions and defaults missing or invalid fields', () => {
    const { guests } = migrate({
      guests: [
        { id: 'legacy' },
        { id: 'valid', cashAmount: 250_000, transferAmount: 125.5, giftDescription: '  Dinnerware set  ' },
        { id: 'invalid', cashAmount: -10, transferAmount: Infinity, giftDescription: {} },
      ],
    });

    expect(guests).toMatchObject([
      { cashAmount: 0, transferAmount: 0, giftDescription: '' },
      { cashAmount: 250_000, transferAmount: 125.5, giftDescription: 'Dinnerware set' },
      { cashAmount: 0, transferAmount: 0, giftDescription: '' },
    ]);
  });

  it('strips null and malformed non-object items from collections without throwing', () => {
    const s = migrate({
      vendors: [null, 'bad', 42, { id: 'v1', name: 'Valid Vendor' }],
      budget: [null, [], { id: 'b1', item: 'Deposit', actual: 100 }],
      tasks: [undefined, false, { id: 't1', title: 'Valid Task' }],
      seserahan: [null, { id: 'e1', name: 'Tray' }],
      shopping: [null, { id: 's1', name: 'Ring' }],
      contacts: [null, { id: 'c1', name: 'Coordinator' }],
      guests: [null, { id: 'g1', name: 'Guest' }],
      trash: [null, { id: 'tr1', collection: 'tasks', item: null }],
    });
    expect(s.vendors.map((v) => v.name)).toEqual(['Valid Vendor']);
    expect(s.budget.map((b) => b.item)).toEqual(['Deposit']);
    expect(s.tasks.map((t) => t.title)).toEqual(['Valid Task']);
    expect(s.seserahan.map((e) => e.name)).toEqual(['Tray']);
    expect(s.shopping.map((i) => i.name)).toEqual(['Ring']);
    expect(s.contacts.map((c) => c.name)).toEqual(['Coordinator']);
    expect(s.guests.map((g) => g.name)).toEqual(['Guest']);
    expect(s.trash).toEqual([]);
  });

  it('migrates and sanitizes sticky notes with deterministic default coords and colors', () => {
    const s = migrate({
      notes: [
        {
          id: 'n1',
          title: 'Ceremony',
          content: 'Strings quartet',
          color: 'sage',
          pinned: true,
          tag: '  Music  ',
          x: 120,
          y: 80,
          zIndex: 4,
          createdAt: 1000,
          updatedAt: 2000,
        },
        {
          id: 'n2',
          content: 'Fallback note',
          color: 'unknown-color',
          x: -20,
          createdAt: -5,
        },
        null,
        'bad',
      ],
    });
    expect(s.notes).toHaveLength(2);
    expect(s.notes[0]).toEqual({
      id: 'n1',
      title: 'Ceremony',
      content: 'Strings quartet',
      color: 'sage',
      pinned: true,
      tag: 'Music',
      x: 120,
      y: 80,
      zIndex: 4,
      createdAt: 1000,
      updatedAt: 2000,
    });
    expect(s.notes[1]).toMatchObject({
      id: 'n2',
      title: '',
      content: 'Fallback note',
      color: 'sand',
      pinned: false,
      tag: '',
      x: 20,
      zIndex: 2,
      createdAt: 0,
      updatedAt: 0,
    });
    expect(s.notes[1].y).toBeGreaterThanOrEqual(20);
  });

  it('preserves positive shopping statusUpdatedAt and drops invalid values', () => {
    const s = migrate({
      shopping: [
        { id: 's1', name: 'Valid', statusUpdatedAt: 1700000000000 },
        { id: 's2', name: 'Negative', statusUpdatedAt: -10 },
        { id: 's3', name: 'Missing' },
      ],
    });
    expect(s.shopping[0].statusUpdatedAt).toBe(1700000000000);
    expect('statusUpdatedAt' in s.shopping[1]).toBe(false);
    expect('statusUpdatedAt' in s.shopping[2]).toBe(false);
  });

  it('normalizes invalid or missing shopping status, negative price, qty, and string fields', () => {
    const s = migrate({
      shopping: [
        { id: 's1', name: 'Partial' },
        { id: 's2', name: 'Negative', price: -25, qty: 0, status: 'bogus', category: 123, store: null },
      ],
    });
    expect(s.shopping[0]).toMatchObject({
      id: 's1',
      name: 'Partial',
      category: '',
      store: '',
      price: 0,
      qty: 1,
      status: 'toBuy',
      icon: '',
      url: '',
      image: '',
      notes: '',
    });
    expect(s.shopping[1]).toMatchObject({
      id: 's2',
      name: 'Negative',
      category: '',
      store: '',
      price: 0,
      qty: 1,
      status: 'toBuy',
      icon: '',
      url: '',
      image: '',
      notes: '',
    });
  });

  it('preserves valid non-default note typography and drops default or invalid values', () => {
    const s = migrate({
      notes: [
        { id: 'n1', content: 'Vows', font: 'serif', fontSize: 'lg' },
        { id: 'n2', content: 'Default', font: 'sans', fontSize: 'md' },
        { id: 'n3', content: 'Invalid', font: 'comic', fontSize: 'huge' },
      ],
    });
    expect(s.notes[0].font).toBe('serif');
    expect(s.notes[0].fontSize).toBe('lg');
    expect('font' in s.notes[1]).toBe(false);
    expect('fontSize' in s.notes[1]).toBe(false);
    expect('font' in s.notes[2]).toBe(false);
    expect('fontSize' in s.notes[2]).toBe(false);
  });
});
describe('task stages in legacy and imported plans', () => {
  it('keeps legacy completion and normalizes the in-progress marker', () => {
    const state = migrate({
      tasks: [
        { id: 'legacy-open', done: false },
        { id: 'legacy-done', done: true },
        { id: 'working', inProgress: true },
        { id: 'completed', done: true, inProgress: true },
        { id: 'invalid', done: 'true', inProgress: 'true' },
      ],
    });
    expect(state.tasks.map(taskStage)).toEqual(['todo', 'done', 'inProgress', 'done', 'todo']);
    expect(state.tasks.map((task) => task.done)).toEqual([false, true, false, true, false]);
    expect(state.tasks[3]).not.toHaveProperty('inProgress');
    expect(state.tasks[4]).not.toHaveProperty('inProgress');
    expect(migrate(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });
});

it('preserves multiline task descriptions and skips missing or invalid values', () => {
  const state = migrate({
    tasks: [
      { id: 'described', description: '  Request samples.\nCompare the colors.  ' },
      { id: 'legacy' },
      { id: 'invalid', description: { text: 'Wrong format' } },
    ],
  });
  expect(state.tasks[0].description).toBe('Request samples.\nCompare the colors.');
  expect(state.tasks[1]).not.toHaveProperty('description');
  expect(state.tasks[2]).not.toHaveProperty('description');
});
