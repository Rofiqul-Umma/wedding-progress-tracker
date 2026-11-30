import type { PlanState } from '@domain/entities/types';
import {
  totalSpent,
  totalBudget,
  remaining,
  paidTotal,
  spent,
  vendorsTotal,
  shoppingLineTotal,
  shoppingTotal,
  seserahanCost,
  seserahanTotal,
  categoryRollup,
  effectiveVendorCost,
} from '@domain/services/budget';
import {
  tasksDone,
  openTasks,
  sesDone,
  shopBought,
  vendorsBooked,
  contentsProgress,
  effectiveSeserahanStatus,
  attendingPax,
  guestsTotalPax,
  guestCashContribution,
  guestTransferContribution,
  guestsCashTotal,
  guestsTransferTotal,
  guestsWithGiftsCount,
} from '@domain/services/progress';
import { getNotifications } from '@domain/services/schedule';
import { categoryCell } from '@domain/value-objects/categories';

/** How a column's cell values should be interpreted and formatted. */
export type ColType = 'text' | 'money' | 'number' | 'date';

export interface ReportColumn {
  key: string;
  /** i18n key resolved by the presentation/CSV layer. */
  labelKey: string;
  type: ColType;
}

export interface ReportSection {
  id: string;
  /** i18n key for the section heading. */
  titleKey: string;
  columns: ReportColumn[];
  /** Raw values keyed by column key (numbers for money/number, ISO for date). */
  rows: Record<string, string | number | null>[];
  /** Optional footer totals row, keyed by column key. */
  totals?: Record<string, string | number | null>;
}

export interface ReportStat {
  labelKey: string;
  /** Pre-formatted display string. */
  value: string;
}

export interface ReportModel {
  sections: ReportSection[];
}

/** Formatters + translator the CSV serializer needs from the caller. */
export interface ReportFmt {
  /** i18next-compatible translator (supports count/amount interpolation). */
  t: (key: string, opts?: Record<string, unknown>) => string;
  money: (n: number, maximumFractionDigits?: number) => string;
  date: (s: string) => string;
}

/**
 * Build a typed, presentation-agnostic model of the whole plan. Pure: no React,
 * no DOM, no wall-clock (notifications use the injectable `now`). The same model
 * drives both the on-screen report tables and the CSV export, so the two never
 * drift apart.
 */
export function buildReportModel(
  state: PlanState,
  now: Date = new Date(),
): ReportModel {
  const sections: ReportSection[] = [];

  // Budget by category
  const catRows = categoryRollup(
    state.budget,
    state.vendors,
    state.shopping,
    state.seserahan,
  ).map((c) => ({
    name: categoryCell(c.name),
    estimated: c.estimated,
    actual: c.actual,
    over: c.over ? 'report.overTarget' : 'report.onTarget',
  }));
  sections.push({
    id: 'budgetByCategory',
    titleKey: 'report.sec.budgetByCategory',
    columns: [
      { key: 'name', labelKey: 'report.col.category', type: 'text' },
      { key: 'estimated', labelKey: 'report.col.estimated', type: 'money' },
      { key: 'actual', labelKey: 'report.col.actual', type: 'money' },
      { key: 'over', labelKey: 'report.col.status', type: 'text' },
    ],
    rows: catRows,
    totals: catRows.length
      ? {
          name: 'report.total',
          estimated: catRows.reduce((a, r) => a + r.estimated, 0),
          actual: catRows.reduce((a, r) => a + r.actual, 0),
          over: null,
        }
      : undefined,
  });

  // Budget line items
  const budgetRows = state.budget.map((b) => ({
    item: b.item,
    category: categoryCell(b.category),
    estimated: b.estimated,
    actual: b.actual,
    paid: b.paid ? 'report.yes' : 'report.no',
  }));
  sections.push({
    id: 'budgetItems',
    titleKey: 'report.sec.budgetItems',
    columns: [
      { key: 'item', labelKey: 'report.col.item', type: 'text' },
      { key: 'category', labelKey: 'report.col.category', type: 'text' },
      { key: 'estimated', labelKey: 'report.col.estimated', type: 'money' },
      { key: 'actual', labelKey: 'report.col.actual', type: 'money' },
      { key: 'paid', labelKey: 'report.col.paid', type: 'text' },
    ],
    rows: budgetRows,
    totals: budgetRows.length
      ? {
          item: 'report.total',
          category: null,
          estimated: state.budget.reduce((a, b) => a + (+b.estimated || 0), 0),
          actual: spent(state.budget),
          paid: null,
        }
      : undefined,
  });

  // Vendors
  const vendorRows = state.vendors.map((v) => {
    const linked = v.contactId
      ? state.contacts.find((c) => c.id === v.contactId)
      : undefined;
    return {
      name: v.name,
      category: categoryCell(v.category),
      // A count only — the full breakdown lives in the vendor preview. Emitted
      // as the JSON descriptor `resolveText` decodes, so it localizes in both
      // the on-screen table and the CSV.
      items: v.items?.length
        ? JSON.stringify({ key: 'vendors.itemCount', count: v.items.length })
        : '',
      cost: effectiveVendorCost(v),
      deposit: v.status === 'deposit' ? v.deposit ?? 0 : null,
      status: `status.vendor.${v.status}`,
      contact: linked ? linked.name : v.contact,
      phone: linked ? linked.phone : v.phone,
    };
  });
  sections.push({
    id: 'vendors',
    titleKey: 'report.sec.vendors',
    columns: [
      { key: 'name', labelKey: 'report.col.vendor', type: 'text' },
      { key: 'category', labelKey: 'report.col.category', type: 'text' },
      { key: 'items', labelKey: 'report.col.items', type: 'text' },
      { key: 'cost', labelKey: 'report.col.cost', type: 'money' },
      { key: 'deposit', labelKey: 'report.col.deposit', type: 'money' },
      { key: 'status', labelKey: 'report.col.status', type: 'text' },
      { key: 'contact', labelKey: 'report.col.contact', type: 'text' },
      { key: 'phone', labelKey: 'report.col.phone', type: 'text' },
    ],
    rows: vendorRows,
    totals: vendorRows.length
      ? {
          name: 'report.total',
          category: null,
          items: null,
          cost: vendorsTotal(state.vendors),
          deposit: state.vendors.reduce(
            (a, v) => a + (v.status === 'deposit' ? +(v.deposit ?? 0) || 0 : 0),
            0,
          ),
          status: null,
          contact: null,
          phone: null,
        }
      : undefined,
  });

  // Tasks
  sections.push({
    id: 'tasks',
    titleKey: 'report.sec.tasks',
    columns: [
      { key: 'title', labelKey: 'report.col.task', type: 'text' },
      { key: 'cat', labelKey: 'report.col.category', type: 'text' },
      { key: 'due', labelKey: 'report.col.due', type: 'date' },
      { key: 'done', labelKey: 'report.col.status', type: 'text' },
    ],
    rows: state.tasks.map((t) => ({
      title: t.title,
      cat: categoryCell(t.cat),
      due: t.due,
      done: t.done ? 'report.done' : 'report.open',
    })),
  });

  // Seserahan
  const sesRows = state.seserahan.map((s) => {
    const progress = contentsProgress(s);
    return {
      name: s.name,
      category: categoryCell(s.category),
      qty: s.qty,
      contents: progress ? `${progress.done}/${progress.total}` : '',
      cost: seserahanCost(s),
      status: `status.ses.${effectiveSeserahanStatus(s)}`,
    };
  });
  sections.push({
    id: 'seserahan',
    titleKey: 'report.sec.seserahan',
    columns: [
      { key: 'name', labelKey: 'report.col.item', type: 'text' },
      { key: 'category', labelKey: 'report.col.category', type: 'text' },
      { key: 'qty', labelKey: 'report.col.qty', type: 'number' },
      { key: 'contents', labelKey: 'report.col.contents', type: 'text' },
      { key: 'cost', labelKey: 'report.col.cost', type: 'money' },
      { key: 'status', labelKey: 'report.col.status', type: 'text' },
    ],
    rows: sesRows,
    totals: sesRows.length
      ? {
          name: 'report.total',
          category: null,
          qty: state.seserahan.reduce((a, s) => a + (+s.qty || 0), 0),
          contents: null,
          cost: seserahanTotal(state.seserahan),
          status: null,
        }
      : undefined,
  });

  // Shopping
  const shopRows = state.shopping.map((s) => ({
    name: s.name,
    category: categoryCell(s.category),
    store: s.store,
    price: s.price,
    qty: s.qty,
    total: shoppingLineTotal(s),
    status: `status.shop.${s.status}`,
  }));
  sections.push({
    id: 'shopping',
    titleKey: 'report.sec.shopping',
    columns: [
      { key: 'name', labelKey: 'report.col.item', type: 'text' },
      { key: 'category', labelKey: 'report.col.category', type: 'text' },
      { key: 'store', labelKey: 'report.col.store', type: 'text' },
      { key: 'price', labelKey: 'report.col.price', type: 'money' },
      { key: 'qty', labelKey: 'report.col.qty', type: 'number' },
      { key: 'total', labelKey: 'report.col.total', type: 'money' },
      { key: 'status', labelKey: 'report.col.status', type: 'text' },
    ],
    rows: shopRows,
    totals: shopRows.length
      ? {
          name: 'report.total',
          category: null,
          store: null,
          price: null,
          qty: state.shopping.reduce((a, s) => a + (+s.qty || 0), 0),
          total: shoppingTotal(state.shopping),
          status: null,
        }
      : undefined,
  });

  // Contacts
  sections.push({
    id: 'contacts',
    titleKey: 'report.sec.contacts',
    columns: [
      { key: 'name', labelKey: 'report.col.name', type: 'text' },
      { key: 'role', labelKey: 'report.col.role', type: 'text' },
      { key: 'phone', labelKey: 'report.col.phone', type: 'text' },
      { key: 'social', labelKey: 'report.col.social', type: 'text' },
    ],
    rows: state.contacts.map((c) => ({
      name: c.name,
      role: c.role,
      phone: c.phone,
      social: c.social,
    })),
  });

  // Guests
  const p1Name = state.wedding.p1.trim();
  const p2Name = state.wedding.p2.trim();
  const guests = state.guests ?? [];
  const guestRows = guests.map((g) => ({
    name: g.name,
    side:
      g.side === 'p1'
        ? p1Name || 'guests.sideP1'
        : g.side === 'p2'
          ? p2Name || 'guests.sideP2'
          : 'guests.sideBoth',
    invitationType:
      g.invitationType === 'physical'
        ? 'guests.invPhysical'
        : 'guests.invDigital',
    category: categoryCell(g.category),
    rsvp: `status.rsvp.${g.rsvp}`,
    pax: g.pax,
    cash: guestCashContribution(g) || null,
    transfer: guestTransferContribution(g) || null,
    gift: g.giftDescription?.trim() || '',
    phone: g.phone,
    notes: g.notes,
  }));
  sections.push({
    id: 'guests',
    titleKey: 'report.sec.guests',
    columns: [
      { key: 'name', labelKey: 'report.col.name', type: 'text' },
      { key: 'side', labelKey: 'report.col.side', type: 'text' },
      { key: 'invitationType', labelKey: 'report.col.invitationType', type: 'text' },
      { key: 'category', labelKey: 'report.col.category', type: 'text' },
      { key: 'rsvp', labelKey: 'report.col.status', type: 'text' },
      { key: 'pax', labelKey: 'report.col.pax', type: 'number' },
      { key: 'cash', labelKey: 'report.col.cash', type: 'money' },
      { key: 'transfer', labelKey: 'report.col.transfer', type: 'money' },
      { key: 'gift', labelKey: 'report.col.gift', type: 'text' },
      { key: 'phone', labelKey: 'report.col.phone', type: 'text' },
      { key: 'notes', labelKey: 'report.col.notes', type: 'text' },
    ],
    rows: guestRows,
    totals: guestRows.length
      ? {
          name: 'report.total',
          side: null,
          invitationType: null,
          category: null,
          rsvp: null,
          pax: guestsTotalPax(guests),
          cash: guestsCashTotal(guests),
          transfer: guestsTransferTotal(guests),
          gift: null,
          phone: null,
          notes: null,
        }
      : undefined,
  });

  // Action items (overdue/soon tasks + outstanding payments)
  sections.push({
    id: 'actionItems',
    titleKey: 'report.sec.actionItems',
    columns: [
      { key: 'title', labelKey: 'report.col.item', type: 'text' },
      { key: 'area', labelKey: 'report.col.area', type: 'text' },
      { key: 'detail', labelKey: 'report.col.detail', type: 'text' },
    ],
    rows: getNotifications(state, now).map((n) => ({
      title: n.title,
      area: `nav.${n.page}`,
      // Encode the i18n descriptor so the caller can resolve it with counts.
      detail: JSON.stringify(n.message),
    })),
  });

  return { sections };
}

/** Summary headline figures for the report's stat strip. */
export function buildReportStats(
  state: PlanState,
  fmt: Pick<ReportFmt, 'money'>,
): ReportStat[] {
  const rem = remaining(
    state.wedding,
    state.budget,
    state.vendors,
    state.shopping,
    state.seserahan,
  );
  return [
    {
      labelKey: 'report.stat.budgetUsed',
      value: `${fmt.money(totalSpent(state.budget, state.vendors, state.shopping, state.seserahan))} / ${fmt.money(totalBudget(state.wedding))}`,
    },
    {
      labelKey: rem < 0 ? 'budget.stripOver' : 'report.stat.remaining',
      value: fmt.money(Math.abs(rem)),
    },
    {
      labelKey: 'report.stat.paid',
      value: fmt.money(
        paidTotal(state.budget, state.vendors, state.shopping, state.seserahan),
      ),
    },
    {
      labelKey: 'report.stat.vendorsCommitted',
      value: fmt.money(vendorsTotal(state.vendors)),
    },
    {
      labelKey: 'report.stat.seserahanTotal',
      value: fmt.money(seserahanTotal(state.seserahan)),
    },
    {
      labelKey: 'report.stat.shoppingTotal',
      value: fmt.money(shoppingTotal(state.shopping)),
    },
    {
      labelKey: 'report.stat.tasks',
      value: `${tasksDone(state.tasks)} / ${state.tasks.length}`,
    },
    {
      labelKey: 'report.stat.openTasks',
      value: String(openTasks(state.tasks)),
    },
    {
      labelKey: 'report.stat.vendorsBooked',
      value: `${vendorsBooked(state.vendors)} / ${state.vendors.length}`,
    },
    {
      labelKey: 'report.stat.seserahan',
      value: `${sesDone(state.seserahan)} / ${state.seserahan.length}`,
    },
    {
      labelKey: 'report.stat.shopping',
      value: `${shopBought(state.shopping)} / ${state.shopping.length}`,
    },
    {
      labelKey: 'report.stat.guestsAttending',
      value: `${attendingPax(state.guests ?? [])} / ${guestsTotalPax(state.guests ?? [])} pax`,
    },
    {
      labelKey: 'report.stat.guestCash',
      value: (() => {
        const total = guestsCashTotal(state.guests ?? []);
        return fmt.money(total, Number.isInteger(total) ? 0 : 2);
      })(),
    },
    {
      labelKey: 'report.stat.guestTransfer',
      value: (() => {
        const total = guestsTransferTotal(state.guests ?? []);
        return fmt.money(total, Number.isInteger(total) ? 0 : 2);
      })(),
    },
    {
      labelKey: 'report.stat.guestGifts',
      value: String(guestsWithGiftsCount(state.guests ?? [])),
    },
  ];
}

/** Resolve one cell to its display string using the caller's formatters. */
export function formatCell(
  value: string | number | null,
  type: ColType,
  fmt: ReportFmt,
): string {
  if (value === null || value === '') return '';
  if (type === 'money') {
    const n = Number(value);
    return fmt.money(n, Number.isInteger(n) ? 0 : 2);
  }
  if (type === 'number') return String(value);
  if (type === 'date') return fmt.date(String(value));
  // text: value may be an i18n key, a JSON action descriptor, or plain text.
  return resolveText(String(value), fmt);
}

/** Resolve a `text` cell: JSON descriptor → i18n string → key lookup → literal. */
function resolveText(raw: string, fmt: ReportFmt): string {
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const d = JSON.parse(raw) as { key: string; count?: number; amount?: number };
      if (d && typeof d.key === 'string') {
        if (typeof d.amount === 'number') return fmt.t(d.key, { amount: fmt.money(d.amount) });
        if (typeof d.count === 'number') return fmt.t(d.key, { count: d.count });
        return fmt.t(d.key);
      }
    } catch {
      /* fall through to literal */
    }
  }
  // A dotted key like "status.vendor.paid" resolves via i18n; unknown keys
  // return themselves from i18next, which is fine for plain-text cells.
  return /^[a-z][\w]*(\.[\w]+)+$/i.test(raw) ? fmt.t(raw) : raw;
}

/** Escape a single field for RFC-4180 CSV. */
function csvField(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Serialize one report row to CSV using the section's column definitions. */
function serializeCsvRow(
  row: Record<string, string | number | null>,
  columns: ReportColumn[],
  fmt: ReportFmt,
): string {
  return columns
    .map((col) => {
      const value = row[col.key];
      if (value === null || value === undefined || value === '') return '';
      if (col.type === 'money' || col.type === 'number') {
        const n = Number(value);
        return Number.isFinite(n) ? String(n) : '';
      }
      if (col.type === 'date') return csvField(fmt.date(String(value)));
      return csvField(resolveText(String(value), fmt));
    })
    .join(',');
}

/**
 * Serialize the model to a single stacked CSV (opens directly in Excel). Money
 * and number columns emit raw numeric values so Excel can sum them; dates and
 * text are localized via the passed formatters. Sections are separated by a
 * title row and a blank line.
 */
export function reportModelToCsv(model: ReportModel, fmt: ReportFmt): string {
  const lines: string[] = [];

  for (const section of model.sections) {
    lines.push(csvField(fmt.t(section.titleKey)));
    lines.push(section.columns.map((c) => csvField(fmt.t(c.labelKey))).join(','));

    for (const row of section.rows) {
      lines.push(serializeCsvRow(row, section.columns, fmt));
    }

    if (section.rows.length > 0 && section.totals) {
      lines.push(serializeCsvRow(section.totals, section.columns, fmt));
    }

    lines.push('');
  }

  return lines.join('\r\n');
}
