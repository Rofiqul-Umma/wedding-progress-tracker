import { describe, it, expect } from 'vitest';
import type { PlanState } from '@domain/entities/types';
import { seed } from '@infrastructure/persistence/seed';
import { migrate } from '@infrastructure/persistence/migrate';
import {
  buildReportModel,
  buildReportStats,
  reportModelToCsv,
  type ReportFmt,
} from './report';

// Identity-ish formatters: keep i18n keys verbatim so assertions are stable,
// but resolve the {{count}}/{{amount}} placeholders the way the app does.
const fmt: ReportFmt = {
  t: (k) => k,
  money: (n) => `$${n}`,
  date: (s) => (s ? `D(${s})` : ''),
};

function sectionIds(state: PlanState): string[] {
  return buildReportModel(state).sections.map((s) => s.id);
}

describe('buildReportModel', () => {
  it('includes every section', () => {
    expect(sectionIds(seed())).toEqual([
      'budgetByCategory',
      'budgetItems',
      'vendors',
      'tasks',
      'seserahan',
      'shopping',
      'contacts',
      'guests',
      'actionItems',
    ]);
  });

  it('row counts match the plan collections', () => {
    const state = seed();
    const model = buildReportModel(state);
    const byId = Object.fromEntries(model.sections.map((s) => [s.id, s.rows]));
    expect(byId.budgetItems).toHaveLength(state.budget.length);
    expect(byId.vendors).toHaveLength(state.vendors.length);
    expect(byId.tasks).toHaveLength(state.tasks.length);
    expect(byId.seserahan).toHaveLength(state.seserahan.length);
    expect(byId.shopping).toHaveLength(state.shopping.length);
    expect(byId.contacts).toHaveLength(state.contacts.length);
    expect(byId.guests).toHaveLength(state.guests.length);
  });

  it('yields all sections with zero rows for an empty plan', () => {
    const empty = migrate({});
    const model = buildReportModel(empty);
    expect(model.sections).toHaveLength(9);
    for (const s of model.sections) {
      expect(s.rows).toHaveLength(0);
      expect(s.totals).toBeUndefined();
    }
  });

  it('includes vendor, shopping, and finished seserahan spend in budgetByCategory', () => {
    const state = migrate({
      wedding: { p1: '', p2: '', date: '', venue: '', budget: 2000, avatar1: '', avatar2: '' },
      budget: [{ id: 'b1', category: 'Venue', item: 'Hall', estimated: 100, actual: 100, paid: true }],
      vendors: [
        { id: 'v1', name: 'Florist', category: 'Venue', contact: '', phone: '', social: '', cost: 250, items: [], status: 'paid', deposit: 0, notes: '' },
      ],
      shopping: [
        { id: 's1', name: 'Lights', category: 'Decor', store: '', price: 40, qty: 3, status: 'purchased', url: '', image: '', notes: '' },
      ],
      seserahan: [
        { id: 't1', name: 'Tray 1', category: 'Busana', qty: 2, cost: 180, status: 'finished', contents: [], url: '', image: '', notes: '' },
        { id: 't2', name: 'Tray 2', category: 'Busana', qty: 1, cost: 300, status: 'pending', contents: [], url: '', image: '', notes: '' },
      ],
    });
    const model = buildReportModel(state);
    const byCat = model.sections.find((s) => s.id === 'budgetByCategory')!;
    expect(byCat.rows).toEqual([
      { name: 'categories.venue', estimated: 100, actual: 350, over: 'report.overTarget' },
      { name: 'categories.busana', estimated: 0, actual: 180, over: 'report.onTarget' },
      { name: 'Decor', estimated: 0, actual: 120, over: 'report.onTarget' },
    ]);

    const stats = Object.fromEntries(
      buildReportStats(state, fmt).map((s) => [s.labelKey, s.value]),
    );
    expect(stats['report.stat.budgetUsed']).toBe('$650 / $2000');
    expect(stats['report.stat.remaining']).toBe('$1350');
    expect(stats['report.stat.paid']).toBe('$650');
    expect(stats['report.stat.seserahanTotal']).toBe('$480');
    expect(stats['report.stat.shoppingTotal']).toBe('$120');
  });

  it('populates totals on numeric sections and shopping line totals', () => {
    const state = migrate({
      wedding: { p1: '', p2: '', date: '', venue: '', budget: 5000, avatar1: '', avatar2: '' },
      budget: [
        { id: 'b1', category: 'Venue', item: 'Hall', estimated: 1000, actual: 900, paid: true },
        { id: 'b2', category: 'Food', item: 'Snacks', estimated: 200, actual: 250, paid: false },
      ],
      vendors: [
        { id: 'v1', name: 'Florist', category: 'Decor', contact: '', phone: '', social: '', cost: 600, items: [], status: 'deposit', deposit: 200, notes: '' },
        { id: 'v2', name: 'Photo', category: 'Photo', contact: '', phone: '', social: '', cost: 900, items: [], status: 'paid', deposit: 0, notes: '' },
      ],
      seserahan: [
        { id: 't1', name: 'Tray 1', category: 'Busana', qty: 2, cost: 180, status: 'finished', contents: [], url: '', image: '', notes: '' },
        { id: 't2', name: 'Tray 2', category: 'Busana', qty: 1, cost: 300, status: 'pending', contents: [], url: '', image: '', notes: '' },
      ],
      shopping: [
        { id: 's1', name: 'Lights', category: 'Decor', store: 'Shop A', price: 40, qty: 3, status: 'purchased', url: '', image: '', notes: '' },
        { id: 's2', name: 'Ribbon', category: 'Decor', store: 'Shop B', price: 15, qty: 2, status: 'ordered', url: '', image: '', notes: '' },
      ],
      guests: [
        { id: 'g1', name: 'Alice', side: 'p1', invitationType: 'digital', category: 'Family', rsvp: 'attending', pax: 2, phone: '', notes: '' },
        { id: 'g2', name: 'Bob', side: 'p2', invitationType: 'physical', category: 'Friend', rsvp: 'declined', pax: 3, phone: '', notes: '' },
      ],
    });
    const model = buildReportModel(state);
    const byId = Object.fromEntries(model.sections.map((s) => [s.id, s]));

    expect(byId.budgetByCategory.totals).toEqual({
      name: 'report.total',
      estimated: 1200,
      actual: 2550,
      over: null,
    });
    expect(byId.budgetItems.totals).toEqual({
      item: 'report.total',
      category: null,
      estimated: 1200,
      actual: 1150,
      paid: null,
    });
    expect(byId.vendors.totals).toEqual({
      name: 'report.total',
      category: null,
      items: null,
      cost: 1500,
      deposit: 200,
      status: null,
      contact: null,
      phone: null,
    });
    expect(byId.seserahan.totals).toEqual({
      name: 'report.total',
      category: null,
      qty: 3,
      contents: null,
      cost: 480,
      status: null,
    });
    expect(byId.shopping.rows[0]).toMatchObject({ total: 120 });
    expect(byId.shopping.rows[1]).toMatchObject({ total: 30 });
    expect(byId.shopping.totals).toEqual({
      name: 'report.total',
      category: null,
      store: null,
      price: null,
      qty: 5,
      total: 150,
      status: null,
    });
    expect(byId.guests.totals).toEqual({
      name: 'report.total',
      side: null,
      invitationType: null,
      category: null,
      rsvp: null,
      pax: 5,
      cash: 0,
      transfer: 0,
      gift: null,
      phone: null,
      notes: null,
    });
    expect(byId.tasks.totals).toBeUndefined();
    expect(byId.contacts.totals).toBeUndefined();
    expect(byId.actionItems.totals).toBeUndefined();
  });

  it('includes guest cash, bank transfers, and gifts in report rows, totals, stats, and CSV', () => {
    const state = migrate({
      guests: [
        {
          id: 'g1',
          name: 'Alice',
          side: 'p1',
          invitationType: 'digital',
          category: 'Family',
          rsvp: 'attending',
          pax: 2,
          cashAmount: 125.25,
          transferAmount: 200,
          giftDescription: 'Tea set',
        },
        {
          id: 'g2',
          name: 'Bob',
          side: 'p2',
          invitationType: 'physical',
          category: 'Friend',
          rsvp: 'declined',
          pax: 1,
          cashAmount: 50,
          giftDescription: '  Toaster  ',
        },
      ],
    });

    const model = buildReportModel(state);
    const guestsSec = model.sections.find((s) => s.id === 'guests')!;
    expect(guestsSec.rows[0]).toMatchObject({
      name: 'Alice',
      cash: 125.25,
      transfer: 200,
      gift: 'Tea set',
    });
    expect(guestsSec.rows[1]).toMatchObject({
      name: 'Bob',
      cash: 50,
      transfer: null,
      gift: 'Toaster',
    });
    expect(guestsSec.totals).toMatchObject({
      pax: 3,
      cash: 175.25,
      transfer: 200,
      gift: null,
    });

    const stats = Object.fromEntries(
      buildReportStats(state, fmt).map((s) => [s.labelKey, s.value]),
    );
    expect(stats['report.stat.guestCash']).toBe('$175.25');
    expect(stats['report.stat.guestTransfer']).toBe('$200');
    expect(stats['report.stat.guestGifts']).toBe('2');

    const csv = reportModelToCsv(model, fmt);
    expect(csv).toContain('report.col.cash,report.col.transfer,report.col.gift');
    expect(csv).toContain('125.25,200,Tea set');
    expect(csv).toContain('report.total,,,,,3,175.25,200,');
  });

  it('resolves linked vendor contacts from state.contacts', () => {
    const state = migrate({
      contacts: [
        { id: 'c1', name: 'Reneé Adler', role: 'Coordinator', phone: '555-0182', social: '', notes: '' },
      ],
      vendors: [
        {
          id: 'v1',
          name: 'Ivy Barn',
          category: 'Venue',
          contact: 'Old Name',
          contactId: 'c1',
          phone: '000-0000',
          social: '',
          cost: 500,
          items: [],
          status: 'booked',
          notes: '',
        },
        {
          id: 'v2',
          name: 'Cake Co',
          category: 'Cake',
          contact: 'Sam',
          phone: '555-9999',
          social: '',
          cost: 200,
          items: [],
          status: 'booked',
          notes: '',
        },
      ],
    });
    const model = buildReportModel(state);
    const vendors = model.sections.find((s) => s.id === 'vendors')!;
    expect(vendors.rows[0]).toMatchObject({ contact: 'Reneé Adler', phone: '555-0182' });
    expect(vendors.rows[1]).toMatchObject({ contact: 'Sam', phone: '555-9999' });
  });
});

describe('buildReportStats', () => {
  it('summarizes budget and progress figures', () => {
    const state = seed();
    const stats = buildReportStats(state, fmt);
    const byLabel = Object.fromEntries(stats.map((s) => [s.labelKey, s.value]));
    const done = state.tasks.filter((t) => t.done).length;
    expect(byLabel['report.stat.tasks']).toBe(`${done} / ${state.tasks.length}`);
    // budget used shows spent / total
    expect(byLabel['report.stat.budgetUsed']).toContain('/');
  });

  it('switches remaining label to budget.stripOver when over budget', () => {
    const state = migrate({
      wedding: { p1: '', p2: '', date: '', venue: '', budget: 500, avatar1: '', avatar2: '' },
      budget: [{ id: 'b1', category: 'Venue', item: 'Hall', estimated: 500, actual: 800, paid: true }],
    });
    const stats = buildReportStats(state, fmt);
    const byLabel = Object.fromEntries(stats.map((s) => [s.labelKey, s.value]));
    expect(byLabel['budget.stripOver']).toBe('$300');
    expect(byLabel['report.stat.remaining']).toBeUndefined();
  });
});

describe('reportModelToCsv', () => {
  it('emits a title row and header row per section', () => {
    const csv = reportModelToCsv(buildReportModel(seed()), fmt);
    expect(csv).toContain('report.sec.vendors');
    expect(csv).toContain('report.col.vendor');
    expect(csv).toContain('report.sec.budgetItems');
  });

  it('emits raw numbers for money/number columns', () => {
    const state = migrate({
      vendors: [
        { id: 'v1', name: 'Ivy', category: 'Venue', contact: '', phone: '', social: '', cost: 14500, status: 'paid', notes: '' },
      ],
    });
    const csv = reportModelToCsv(buildReportModel(state), fmt);
    // raw 14500, not "$14500"
    expect(csv).toMatch(/(^|,)14500(,|\r|\n)/);
    expect(csv).not.toContain('$14500');
  });

  it('escapes fields containing commas and quotes', () => {
    const state = migrate({
      contacts: [
        { id: 'c1', name: 'Adler, Reneé', role: 'Says "hi"', phone: '', social: '', notes: '' },
      ],
    });
    const csv = reportModelToCsv(buildReportModel(state), fmt);
    expect(csv).toContain('"Adler, Reneé"');
    expect(csv).toContain('"Says ""hi"""');
  });

  it('still emits headers for an empty plan', () => {
    const csv = reportModelToCsv(buildReportModel(migrate({})), fmt);
    expect(csv).toContain('report.sec.contacts');
    expect(csv).toContain('report.col.social');
  });

  it('emits empty string instead of NaN for non-finite numeric cells', () => {
    const csv = reportModelToCsv(
      {
        sections: [
          {
            id: 'test',
            titleKey: 'report.sec.budgetItems',
            columns: [
              { key: 'item', labelKey: 'report.col.item', type: 'text' },
              { key: 'actual', labelKey: 'report.col.actual', type: 'money' },
              { key: 'qty', labelKey: 'report.col.qty', type: 'number' },
            ],
            rows: [{ item: 'Broken', actual: 'not-a-number', qty: Number.NaN }],
          },
        ],
      },
      fmt,
    );
    expect(csv).not.toContain('NaN');
    expect(csv).toContain('Broken,,');
  });

  it('includes section total rows with raw numbers in CSV export', () => {
    const state = migrate({
      seserahan: [
        { id: 't1', name: 'Tray 1', category: 'Busana', qty: 2, cost: 150, status: 'finished', contents: [], url: '', image: '', notes: '' },
        { id: 't2', name: 'Tray 2', category: 'Busana', qty: 1, cost: 250, status: 'pending', contents: [], url: '', image: '', notes: '' },
      ],
      shopping: [
        { id: 's1', name: 'Lights', category: 'Decor', store: 'Shop A', price: 40, qty: 3, status: 'purchased', url: '', image: '', notes: '' },
      ],
    });
    const csv = reportModelToCsv(buildReportModel(state), fmt);
    expect(csv).toContain('report.total,,3,,400,');
    expect(csv).toContain('report.total,,,,3,120,');
  });
});
