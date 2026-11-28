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
    for (const s of model.sections) expect(s.rows).toHaveLength(0);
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
});
