import { describe, it, expect } from 'vitest';
import type {
  BudgetItem,
  SeserahanItem,
  ShoppingItem,
  Vendor,
  Wedding,
} from '@domain/entities/types';
import {
  spent,
  totalBudget,
  remaining,
  paidTotal,
  budgetUsedPct,
  vendorsTotal,
  vendorsPaid,
  vendorItemsTotal,
  effectiveVendorCost,
  shoppingLineTotal,
  shoppingPaid,
  shoppingTotal,
  seserahanCost,
  seserahanPaid,
  seserahanTotal,
  totalSpent,
  categoryRollup,
  maxCategoryValue,
  paidVendorEntries,
  paidShoppingItems,
  paidSeserahanItems,
} from './budget';

const item = (over: Partial<BudgetItem> = {}): BudgetItem => ({
  id: 'b' + Math.random(),
  category: 'Venue',
  item: 'Rental',
  estimated: 100,
  actual: 100,
  paid: false,
  ...over,
});

const wedding: Wedding = {
  p1: '',
  p2: '',
  date: '',
  venue: '',
  budget: 1000,
  avatar1: '',
  avatar2: '',
};

describe('budget service', () => {
  it('sums actual spend, ignoring non-numeric values', () => {
    const budget = [
      item({ actual: 100 }),
      item({ actual: 250 }),
      item({ actual: NaN as unknown as number }),
    ];
    expect(spent(budget)).toBe(350);
  });

  it('reads the wedding budget target with a 0 fallback', () => {
    expect(totalBudget(wedding)).toBe(1000);
    expect(totalBudget({ ...wedding, budget: NaN as unknown as number })).toBe(0);
  });

  it('computes remaining as target minus spend (negative when over)', () => {
    expect(remaining(wedding, [item({ actual: 400 })])).toBe(600);
    expect(remaining({ ...wedding, budget: 300 }, [item({ actual: 400 })])).toBe(-100);
  });

  it('totals only paid items', () => {
    const budget = [
      item({ actual: 100, paid: true }),
      item({ actual: 250, paid: false }),
      item({ actual: 50, paid: true }),
    ];
    expect(paidTotal(budget)).toBe(150);
  });

  it('caps budget-used percentage at 100, clamps negatives to 0, and returns 0 without a target', () => {
    expect(budgetUsedPct(wedding, [item({ actual: 250 })])).toBe(25);
    expect(budgetUsedPct(wedding, [item({ actual: 5000 })])).toBe(100);
    expect(budgetUsedPct(wedding, [item({ actual: -250 })])).toBe(0);
    expect(budgetUsedPct({ ...wedding, budget: 0 }, [item({ actual: 250 })])).toBe(0);
  });

  it('sums vendor costs', () => {
    const vendors = [
      { cost: 1000, items: [] },
      { cost: 500, items: [] },
      { cost: 0, items: [] },
    ] as unknown as Vendor[];
    expect(vendorsTotal(vendors)).toBe(1500);
  });

  it('counts money paid to vendors: full cost when paid, deposit when down payment', () => {
    const vendors = [
      { cost: 1000, status: 'paid', deposit: 0, items: [] },
      { cost: 2000, status: 'deposit', deposit: 500, items: [] },
      { cost: 800, status: 'booked', deposit: 0, items: [] },
      { cost: 400, status: 'inquiry', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    // 1000 (paid) + 500 (deposit) + 0 + 0
    expect(vendorsPaid(vendors)).toBe(1500);
  });

  it('folds vendor payments into total spent, remaining, and used %', () => {
    const budget = [item({ actual: 200 })];
    const vendors = [
      { cost: 1000, status: 'paid', deposit: 0, items: [] },
      { cost: 2000, status: 'deposit', deposit: 300, items: [] },
    ] as unknown as Vendor[];
    // budget 200 + vendors (1000 + 300) = 1500
    expect(totalSpent(budget, vendors)).toBe(1500);
    expect(remaining(wedding, budget, vendors)).toBe(-500); // target 1000
    expect(budgetUsedPct(wedding, budget, vendors)).toBe(100); // capped
  });

  it('derives a vendor cost from its line items, falling back to the flat cost', () => {
    const flat = { cost: 700, items: [] } as unknown as Vendor;
    expect(vendorItemsTotal(flat)).toBeNull();
    expect(effectiveVendorCost(flat)).toBe(700);

    const itemized = {
      cost: 0,
      items: [
        { id: 'i1', name: 'Dinner', qty: 80, price: 105 },
        { id: 'i2', name: 'Staff', qty: 4, price: 300 },
      ],
    } as unknown as Vendor;
    expect(vendorItemsTotal(itemized)).toBe(9600);
    expect(effectiveVendorCost(itemized)).toBe(9600);
  });

  it('sums and pays itemized vendors by their lines, not a stale stored cost', () => {
    const vendors = [
      {
        cost: 1, // stale: an imported backup where the two disagree
        status: 'paid',
        deposit: 0,
        items: [{ id: 'i1', name: 'Coverage', qty: 2, price: 400 }],
      },
      { cost: 500, status: 'booked', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    expect(vendorsTotal(vendors)).toBe(1300);
    expect(vendorsPaid(vendors)).toBe(800);
  });

  it('treats total spent without vendors as budget-only', () => {
    expect(totalSpent([item({ actual: 250 })])).toBe(250);
  });

  it('counts only purchased shopping items as money spent', () => {
    const shopping = [
      { price: 45, qty: 6, status: 'purchased' },
      { price: 4, qty: 80, status: 'ordered' },
      { price: 28, qty: 1, status: 'toBuy' },
    ] as unknown as ShoppingItem[];
    expect(shoppingPaid(shopping)).toBe(270);
    expect(shoppingPaid([])).toBe(0);
  });

  it('clamps a zero or missing shopping quantity to one line', () => {
    const shopping = [
      { price: 50, qty: 0, status: 'purchased' },
      { price: 20, status: 'purchased' },
    ] as unknown as ShoppingItem[];
    expect(shoppingPaid(shopping)).toBe(70);
  });

  it('adds purchased shopping to the paid-off total', () => {
    const budget = [item({ actual: 100, paid: true }), item({ actual: 250, paid: false })];
    const shopping = [
      { price: 45, qty: 6, status: 'purchased' },
      { price: 4, qty: 80, status: 'ordered' },
    ] as unknown as ShoppingItem[];
    expect(paidTotal(budget, [], shopping)).toBe(370);
    // Omitting extra sources keeps the old behaviour the untouched call sites rely on.
    expect(paidTotal(budget)).toBe(100);
  });

  it('includes paid/deposit vendors and finished gift trays in the paid-off total', () => {
    const budget = [item({ actual: 100, paid: true }), item({ actual: 250, paid: false })];
    const vendors = [
      { cost: 500, status: 'paid', deposit: 0, items: [] },
      { cost: 1000, status: 'deposit', deposit: 200, items: [] },
      { cost: 400, status: 'booked', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    const shopping = [{ price: 50, qty: 2, status: 'purchased' }] as unknown as ShoppingItem[];
    const seserahan = [
      { cost: 140, qty: 2, status: 'finished', contents: [] },
      { cost: 90, qty: 1, status: 'pending', contents: [] },
    ] as unknown as SeserahanItem[];
    // budget paid 100 + vendors (500 + 200) + shopping 100 + seserahan 140 = 1040
    expect(paidTotal(budget, vendors, shopping, seserahan)).toBe(1040);
  });

  it('folds purchased shopping into spent, remaining, and used %', () => {
    const budget = [item({ actual: 200 })];
    const vendors = [
      { cost: 300, status: 'paid', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    const shopping = [
      { price: 100, qty: 2, status: 'purchased' },
    ] as unknown as ShoppingItem[];
    // budget 200 + vendor 300 + shopping 200
    expect(totalSpent(budget, vendors, shopping)).toBe(700);
    expect(remaining(wedding, budget, vendors, shopping)).toBe(300); // target 1000
    expect(budgetUsedPct(wedding, budget, vendors, shopping)).toBe(70);
    // Without shopping the same inputs stop at 500.
    expect(totalSpent(budget, vendors)).toBe(500);
  });

  it('rolls categories up, sorts by actual desc, and flags over-estimate', () => {
    const budget = [
      item({ category: 'Venue', estimated: 100, actual: 200 }),
      item({ category: 'Cake', estimated: 500, actual: 250 }),
      item({ category: 'Venue', estimated: 100, actual: 100 }),
    ];
    const roll = categoryRollup(budget);
    // Venue: actual 300 > estimated 200 → over; sorts above Cake (250).
    expect(roll[0].name).toBe('Venue');
    expect(roll[0].actual).toBe(300);
    expect(roll[0].estimated).toBe(200);
    expect(roll[0].over).toBe(true);
    expect(roll[1].name).toBe('Cake');
    expect(roll[1].over).toBe(false);
  });

  it('falls back to "Other" for blank categories', () => {
    const roll = categoryRollup([item({ category: '', actual: 10, estimated: 0 })]);
    expect(roll[0].name).toBe('Other');
  });

  it('lists the vendors money has actually gone to, with the amount', () => {
    const vendors = [
      { id: 'v1', name: 'Paid', cost: 300, status: 'paid', deposit: 0, items: [] },
      { id: 'v2', name: 'Deposit', cost: 800, status: 'deposit', deposit: 200, items: [] },
      { id: 'v3', name: 'Booked', cost: 500, status: 'booked', deposit: 0, items: [] },
      { id: 'v4', name: 'Inquiry', cost: 400, status: 'inquiry', deposit: 0, items: [] },
      // A deposit vendor who has not paid anything yet is not a spend.
      { id: 'v5', name: 'Zero DP', cost: 900, status: 'deposit', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    const entries = paidVendorEntries(vendors);
    expect(entries.map((e) => [e.vendor.id, e.amount])).toEqual([
      ['v1', 300],
      ['v2', 200],
    ]);
    // The headline total is exactly the sum of what the page would list.
    expect(vendorsPaid(vendors)).toBe(entries.reduce((a, e) => a + e.amount, 0));
  });

  it('lists only purchased shopping items, and totals the same set', () => {
    const shopping = [
      { id: 's1', price: 100, qty: 2, status: 'purchased' },
      { id: 's2', price: 50, qty: 1, status: 'ordered' },
      { id: 's3', price: 25, qty: 4, status: 'toBuy' },
    ] as unknown as ShoppingItem[];
    expect(paidShoppingItems(shopping).map((i) => i.id)).toEqual(['s1']);
    expect(shoppingPaid(shopping)).toBe(200);
  });

  it('folds paid vendors and purchased shopping into the category rollup', () => {
    const budget = [item({ category: 'Venue', estimated: 100, actual: 100 })];
    const vendors = [
      { category: 'Venue', cost: 300, status: 'paid', deposit: 0, items: [] },
      // Not yet paid, so it must not reach the rollup.
      { category: 'Cake', cost: 900, status: 'booked', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    const shopping = [
      { category: 'Decor', price: 45, qty: 6, status: 'purchased' },
      { category: 'Decor', price: 80, qty: 1, status: 'toBuy' },
    ] as unknown as ShoppingItem[];
    const roll = categoryRollup(budget, vendors, shopping);
    expect(roll.map((c) => c.name)).toEqual(['Venue', 'Decor']);
    // Venue: budget 100 + vendor 300, still against the budget row's estimate.
    expect(roll[0]).toMatchObject({ actual: 400, estimated: 100, over: true });
    // A category made purely of shopping carries no estimate, so it is never
    // flagged over target.
    expect(roll[1]).toMatchObject({ actual: 270, estimated: 0, over: false });
  });

  it('reproduces the budget-only rollup when the extra sources are omitted', () => {
    const budget = [item({ category: 'Venue', estimated: 100, actual: 100 })];
    expect(categoryRollup(budget)).toEqual(categoryRollup(budget, [], [], []));
  });

  it('counts only finished gift trays (by effective status) and does not multiply by qty', () => {
    const seserahan = [
      { id: 't1', cost: 140, qty: 3, status: 'finished', contents: [] },
      { id: 't2', cost: 320, qty: 1, status: 'onProgress', contents: [] },
      { id: 't3', cost: 90, qty: 1, status: 'pending', contents: [] },
      // Bundle with all contents ticked counts even when stored status is 'pending'.
      {
        id: 't4',
        cost: 200,
        qty: 2,
        status: 'pending',
        contents: [
          { id: 'c1', name: 'A', qty: 1, done: true },
          { id: 'c2', name: 'B', qty: 1, done: true },
        ],
      },
      // Partially done bundle does not count even when stored status is 'finished'.
      {
        id: 't5',
        cost: 180,
        qty: 1,
        status: 'finished',
        contents: [
          { id: 'c3', name: 'C', qty: 1, done: true },
          { id: 'c4', name: 'D', qty: 1, done: false },
        ],
      },
    ] as unknown as SeserahanItem[];
    expect(paidSeserahanItems(seserahan).map((i) => i.id)).toEqual(['t1', 't4']);
    // 140 + 200 = 340 (qty is not multiplied)
    expect(seserahanPaid(seserahan)).toBe(340);
  });

  it('falls back to 0 for NaN or missing gift tray cost', () => {
    expect(seserahanCost({ cost: NaN } as unknown as SeserahanItem)).toBe(0);
    expect(seserahanCost({} as unknown as SeserahanItem)).toBe(0);
  });

  it('folds finished gift trays into spent, remaining, used %, and category rollup', () => {
    const budget = [item({ category: 'Venue', estimated: 100, actual: 100 })];
    const vendors = [
      { category: 'Venue', cost: 200, status: 'paid', deposit: 0, items: [] },
    ] as unknown as Vendor[];
    const shopping = [
      { category: 'Decor', price: 50, qty: 2, status: 'purchased' },
    ] as unknown as ShoppingItem[];
    const seserahan = [
      { id: 't1', category: 'Busana', cost: 200, qty: 2, status: 'finished', contents: [] },
      { id: 't2', category: 'Busana', cost: 500, qty: 1, status: 'pending', contents: [] },
    ] as unknown as SeserahanItem[];

    // budget 100 + vendor 200 + shopping 100 + seserahan 200 = 600
    expect(totalSpent(budget, vendors, shopping, seserahan)).toBe(600);
    expect(remaining(wedding, budget, vendors, shopping, seserahan)).toBe(400);
    expect(budgetUsedPct(wedding, budget, vendors, shopping, seserahan)).toBe(60);

    const roll = categoryRollup(budget, vendors, shopping, seserahan);
    expect(roll.map((c) => c.name)).toEqual(['Venue', 'Busana', 'Decor']);
    expect(roll[1]).toMatchObject({ actual: 200, estimated: 0, over: false });
  });

  it('derives the max bar-scaling value with a floor of 1', () => {
    expect(maxCategoryValue([])).toBe(1);
    const roll = categoryRollup([item({ category: 'A', actual: 50, estimated: 80 })]);
    expect(maxCategoryValue(roll)).toBe(80);
  });

  it('handles prototype-property category names safely in categoryRollup', () => {
    const roll = categoryRollup([
      item({ category: '__proto__', estimated: 100, actual: 120 }),
      item({ category: 'constructor', estimated: 200, actual: 50 }),
    ]);
    expect(roll.map((c) => c.name)).toEqual(['__proto__', 'constructor']);
    expect(roll[0]).toMatchObject({ actual: 120, estimated: 100, over: true });
    expect(roll[1]).toMatchObject({ actual: 50, estimated: 200, over: false });
  });

  it('sums all shopping line totals and all gift tray costs regardless of status', () => {
    const shopping = [
      { price: 45, qty: 6, status: 'purchased' },
      { price: 4, qty: 80, status: 'ordered' },
      { price: 28, qty: 0, status: 'toBuy' },
    ] as unknown as ShoppingItem[];
    expect(shoppingTotal(shopping)).toBe(45 * 6 + 4 * 80 + 28 * 1);
    expect(shoppingTotal([])).toBe(0);

    const seserahan = [
      { cost: 140, qty: 3, status: 'finished', contents: [] },
      { cost: 320, qty: 1, status: 'onProgress', contents: [] },
      { cost: NaN, qty: 1, status: 'pending', contents: [] },
    ] as unknown as SeserahanItem[];
    expect(seserahanTotal(seserahan)).toBe(460);
    expect(seserahanTotal([])).toBe(0);
  });

  it('clamps negative and non-finite shopping prices to 0 across line total, paid, and total', () => {
    const shopping = [
      { price: -50, qty: 2, status: 'purchased' },
      { price: NaN, qty: 3, status: 'purchased' },
      { price: 40, qty: 2, status: 'purchased' },
    ] as unknown as ShoppingItem[];
    expect(shoppingLineTotal(shopping[0])).toBe(0);
    expect(shoppingLineTotal(shopping[1])).toBe(0);
    expect(shoppingPaid(shopping)).toBe(80);
    expect(shoppingTotal(shopping)).toBe(80);
  });
});
