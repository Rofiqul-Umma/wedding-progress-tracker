import type {
  BudgetItem,
  SeserahanItem,
  ShoppingItem,
  Vendor,
  Wedding,
} from '@domain/entities/types';
import { effectiveSeserahanStatus } from '@domain/services/progress';

function finite(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

/** Total actually spent across all budget items. */
export function spent(budget: BudgetItem[]): number {
  return budget.reduce((a, b) => a + finite(b.actual), 0);
}

/** Sum of a vendor's quote line items, or null when it has none. */
export function vendorItemsTotal(v: Vendor): number | null {
  const items = v.items ?? [];
  if (!items.length) return null;
  return items.reduce((a, i) => a + finite(i.price) * Math.max(1, finite(i.qty) || 1), 0);
}

/**
 * The cost to display and sum. An itemized vendor derives it from its lines, so
 * the headline figure can never contradict the breakdown; a flat-cost vendor
 * keeps the hand-entered value.
 */
export function effectiveVendorCost(v: Vendor): number {
  return vendorItemsTotal(v) ?? finite(v.cost);
}

/** One vendor with money already paid, and how much. */
export interface PaidVendorEntry {
  vendor: Vendor;
  amount: number;
}

/**
 * The vendors money has actually gone to: the full cost once a vendor is paid,
 * the recorded down payment while a deposit is outstanding, nothing before
 * that. The single definition of "a vendor that counts as spend", shared by the
 * budget totals and the Budget page's list.
 */
export function paidVendorEntries(vendors: Vendor[]): PaidVendorEntry[] {
  return vendors
    .map((vendor) => ({
      vendor,
      amount:
        vendor.status === 'paid'
          ? effectiveVendorCost(vendor)
          : vendor.status === 'deposit'
            ? +(vendor.deposit ?? 0) || 0
            : 0,
    }))
    .filter((e) => e.amount > 0);
}

/** Money actually paid to vendors. */
export function vendorsPaid(vendors: Vendor[]): number {
  return paidVendorEntries(vendors).reduce((a, e) => a + e.amount, 0);
}

/**
 * The shopping items money has already gone out the door for. Ordered and
 * to-buy items are money not yet spent, so they do not count.
 */
export function paidShoppingItems(shopping: ShoppingItem[]): ShoppingItem[] {
  return shopping.filter((i) => i.status === 'purchased');
}

/** The line total of one shopping item, with the quantity clamped to one line. */
export function shoppingLineTotal(item: ShoppingItem): number {
  return Math.max(0, finite(item.price)) * Math.max(1, finite(item.qty) || 1);
}

/** Money spent on shopping: the line total of every purchased item. */
export function shoppingPaid(shopping: ShoppingItem[]): number {
  return paidShoppingItems(shopping).reduce((a, i) => a + shoppingLineTotal(i), 0);
}

/**
 * The gift trays money has actually gone out the door for: effective status
 * finished (for bundles, every content line must be ticked). Pending and
 * in-progress trays stay committed only and do not count as spent.
 */
export function paidSeserahanItems(items: SeserahanItem[]): SeserahanItem[] {
  return items.filter((i) => effectiveSeserahanStatus(i) === 'finished');
}

/** One gift tray's cost (the tray total; qty is not a multiplier). */
export function seserahanCost(item: SeserahanItem): number {
  return +item.cost || 0;
}

/** Money spent on gift trays: the cost of every finished tray. */
export function seserahanPaid(items: SeserahanItem[]): number {
  return paidSeserahanItems(items).reduce((a, i) => a + seserahanCost(i), 0);
}

/** Total actually spent = budget line items + vendor payments + shopping bought + finished gift trays. */
export function totalSpent(
  budget: BudgetItem[],
  vendors: Vendor[] = [],
  shopping: ShoppingItem[] = [],
  seserahan: SeserahanItem[] = [],
): number {
  return (
    spent(budget) +
    vendorsPaid(vendors) +
    shoppingPaid(shopping) +
    seserahanPaid(seserahan)
  );
}

/** The overall wedding budget target. */
export function totalBudget(wedding: Wedding): number {
  return +wedding.budget || 0;
}

/** Budget remaining (negative means over budget), every payment included. */
export function remaining(
  wedding: Wedding,
  budget: BudgetItem[],
  vendors: Vendor[] = [],
  shopping: ShoppingItem[] = [],
  seserahan: SeserahanItem[] = [],
): number {
  return totalBudget(wedding) - totalSpent(budget, vendors, shopping, seserahan);
}

/** Total already paid off: paid budget rows plus vendor payments, purchased shopping, and finished gift trays. */
export function paidTotal(
  budget: BudgetItem[],
  vendors: Vendor[] = [],
  shopping: ShoppingItem[] = [],
  seserahan: SeserahanItem[] = [],
): number {
  return (
    budget.filter((b) => b.paid).reduce((a, b) => a + (+b.actual || 0), 0) +
    vendorsPaid(vendors) +
    shoppingPaid(shopping) +
    seserahanPaid(seserahan)
  );
}

/** Percentage of budget used (0–100, capped), every payment included. */
export function budgetUsedPct(
  wedding: Wedding,
  budget: BudgetItem[],
  vendors: Vendor[] = [],
  shopping: ShoppingItem[] = [],
  seserahan: SeserahanItem[] = [],
): number {
  const tb = totalBudget(wedding);
  if (tb <= 0) return 0;
  const pct = Math.round((totalSpent(budget, vendors, shopping, seserahan) / tb) * 100);
  if (!Number.isFinite(pct)) return 0;
  return Math.max(0, Math.min(100, pct));
}

/** Sum of all vendor costs (money committed). */
export function vendorsTotal(vendors: Vendor[]): number {
  return vendors.reduce((a, v) => a + effectiveVendorCost(v), 0);
}

/** Sum of all shopping item line totals (all statuses). */
export function shoppingTotal(shopping: ShoppingItem[]): number {
  return shopping.reduce((a, i) => a + shoppingLineTotal(i), 0);
}

/** Sum of all gift tray costs (all statuses; qty is not a multiplier). */
export function seserahanTotal(items: SeserahanItem[]): number {
  return items.reduce((a, i) => a + seserahanCost(i), 0);
}

/** A per-category actual-vs-estimate rollup, sorted by actual descending. */
export interface CategoryRollup {
  name: string;
  actual: number;
  estimated: number;
  /** true when there is an estimate and actual exceeds it. */
  over: boolean;
}

/**
 * Roll spend up by category. Vendors, shopping, and gift trays fold into
 * `actual` only: none carry an estimate, so a category made purely of them
 * keeps `estimated: 0` and is never flagged over target.
 */
export function categoryRollup(
  budget: BudgetItem[],
  vendors: Vendor[] = [],
  shopping: ShoppingItem[] = [],
  seserahan: SeserahanItem[] = [],
): CategoryRollup[] {
  const cats = new Map<string, { act: number; est: number }>();
  const bump = (category: string, actual: number, estimated = 0) => {
    const k = category || 'Other';
    let entry = cats.get(k);
    if (!entry) {
      entry = { act: 0, est: 0 };
      cats.set(k, entry);
    }
    entry.act += finite(actual);
    entry.est += finite(estimated);
  };
  for (const b of budget) {
    bump(b.category, finite(b.actual), finite(b.estimated));
  }
  for (const e of paidVendorEntries(vendors)) {
    bump(e.vendor.category, e.amount);
  }
  for (const i of paidShoppingItems(shopping)) {
    bump(i.category, shoppingLineTotal(i));
  }
  for (const s of paidSeserahanItems(seserahan)) {
    bump(s.category, seserahanCost(s));
  }
  return Array.from(cats.entries())
    .map(([name, c]) => ({
      name,
      actual: c.act,
      estimated: c.est,
      over: c.est > 0 && c.act > c.est,
    }))
    .sort((a, b) => b.actual - a.actual);
}

/** The largest actual/estimate value across categories (min 1), for bar scaling. */
export function maxCategoryValue(rollup: CategoryRollup[]): number {
  return Math.max(1, ...rollup.map((c) => Math.max(c.actual, c.estimated)));
}
