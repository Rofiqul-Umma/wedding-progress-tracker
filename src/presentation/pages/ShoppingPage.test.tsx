import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { Modal } from '@presentation/components/ui/Modal';
import { renderWithProviders } from '../../test/renderWithProviders';
import { BudgetPage } from './BudgetPage';
import { ShoppingPage } from './ShoppingPage';

function measureWorkspace(width: number) {
  let currentWidth = width;
  const measure = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('shopping-workspace') ? new DOMRect(0, 0, currentWidth, 0) : measure.call(this);
  });
  return (nextWidth: number) => {
    currentWidth = nextWidth;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
  };
}

function shoppingMetric(label: string) {
  return screen.getByText(label, { selector: 'dt span' }).closest('dt')?.nextElementSibling;
}

function RemoveSamplePrice() {
  const { setState } = usePlan();
  return <button type="button" onClick={() => setState((state) => ({
    ...state,
    shopping: state.shopping.map((item) => item.name === 'Ring bearer pillow' ? { ...item, price: 0 } : item),
  }))}>Remove sample price</button>;
}

function ShoppingSearch() {
  const { search, setSearch } = useNav();
  return <input aria-label="Search shopping" value={search} onChange={(event) => setSearch(event.target.value)} />;
}

function ModalHost() {
  const { form, closeForm } = useUi();
  return form ? <Modal form={form} onClose={closeForm} /> : null;
}

function ThreeItemsSeed() {
  const { setState } = usePlan();
  return (
    <button
      type="button"
      onClick={() => setState((state) => ({
        ...state,
        shopping: state.shopping.slice(0, 3).map((item, idx) => ({
          ...item,
          status: idx < 2 ? 'purchased' : 'toBuy',
        })),
      }))}
    >
      Seed 2 of 3 purchased
    </button>
  );
}

function CustomCategorySeed() {
  const { setState } = usePlan();
  return (
    <button
      type="button"
      onClick={() => setState((state) => ({
        ...state,
        shopping: [
          ...state.shopping,
          {
            id: 'custom-1',
            name: 'Silk ribbon',
            category: 'BoutiqueRibbon',
            store: 'Ribbonry',
            price: 15,
            qty: 2,
            status: 'toBuy',
            url: '',
            image: '',
            notes: '',
          },
        ],
      }))}
    >
      Add custom category item
    </button>
  );
}

describe('ShoppingPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('defaults to last-status-changed first when an item moves groups', async () => {
    measureWorkspace(750);
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);

    await user.click(screen.getByRole('button', { name: 'Ordered 2' }));
    for (const name of ['Guest favor candles', 'Table numbers (1–15)']) {
      await user.click(screen.getByRole('button', { name: `View ${name}` }));
      const details = within(screen.getByRole('dialog', { name }));
      await user.selectOptions(details.getByRole('combobox', { name: 'Status' }), 'purchased');
      await user.click(details.getByRole('button', { name: 'Save' }));
    }

    await user.click(screen.getByRole('button', { name: 'Purchased 3' }));
    const rows = within(screen.getByRole('list', { name: 'Purchased' })).getAllByRole('button');
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'View Table numbers (1–15)',
      'View Guest favor candles',
      'View String lights (10m)',
    ]);
  });

  it('sorts shopping items ascending and descending by name and price', async () => {
    measureWorkspace(750);
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);

    const rowNames = () => within(screen.getByRole('list', { name: 'To Buy' }))
      .getAllByRole('button').map((row) => row.getAttribute('aria-label'));
    async function sort(value: string) {
      await user.click(screen.getByRole('button', { name: /^Filters/ }));
      const filters = within(screen.getByRole('dialog', { name: 'Filters' }));
      await user.selectOptions(filters.getByRole('combobox', { name: 'Sort' }), value);
      await user.click(filters.getByRole('button', { name: 'Apply' }));
    }

    await sort('name-desc');
    expect(rowNames()).toEqual(['View Ring bearer pillow', 'View Cake knife & server set']);
    await sort('name-asc');
    expect(rowNames()).toEqual(['View Cake knife & server set', 'View Ring bearer pillow']);
    await sort('price-desc');
    expect(rowNames()).toEqual(['View Ring bearer pillow', 'View Cake knife & server set']);
    await sort('price-asc');
    expect(rowNames()).toEqual(['View Cake knife & server set', 'View Ring bearer pillow']);
  });

  it('moves a purchase from the pending estimate into Budget spending and restores it with Undo', async () => {
    measureWorkspace(1080);
    const user = userEvent.setup();
    renderWithProviders(<><ShoppingPage /><section aria-label="Budget"><BudgetPage /></section></>);
    const budget = within(screen.getByRole('region', { name: 'Budget' }));
    const estimate = () => screen.getByText('Pending estimate', { selector: 'dt' }).nextElementSibling;
    expect(estimate()).toHaveTextContent('$60');
    expect(shoppingMetric('Total spent')).toHaveTextContent('$270');
    expect(budget.queryByText('Ring bearer pillow')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View Ring bearer pillow' }));
    const details = within(screen.getByRole('complementary', { name: 'Ring bearer pillow' }));
    await user.selectOptions(details.getByRole('combobox', { name: 'Status' }), 'purchased');
    await user.click(details.getByRole('button', { name: 'Save' }));
    expect(budget.getByText('Ring bearer pillow')).toBeInTheDocument();
    expect(shoppingMetric('Total spent')).toHaveTextContent('$302');
    expect(estimate()).toHaveTextContent('$28');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Purchased 2' })).toHaveFocus());

    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));
    expect(budget.queryByText('Ring bearer pillow')).not.toBeInTheDocument();
    expect(shoppingMetric('Total spent')).toHaveTextContent('$270');
    expect(estimate()).toHaveTextContent('$60');
  });

  it.each([[1080, 'complementary'], [750, 'dialog']] as const)('shows the item details at %i px and returns focus on close', async (width, role) => {
    measureWorkspace(width);
    const user = userEvent.setup();
    renderWithProviders(<><ShoppingPage /><RemoveSamplePrice /></>);
    await user.click(screen.getByRole('button', { name: 'Remove sample price' }));
    expect(screen.getByText('1 without a price')).toBeInTheDocument();
    const item = screen.getByRole('button', { name: 'View Ring bearer pillow' });
    await user.click(item);
    const pane = within(screen.getByRole(role, { name: 'Ring bearer pillow' }));
    expect(pane.getByRole('link', { name: 'Open product link' })).toBeInTheDocument();
    expect(pane.getByText('Etsy — LinenLoom')).toBeInTheDocument();
    expect(pane.getAllByText('Price not set')).toHaveLength(2);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(item).toHaveFocus());
  });

  it('selects the first item on wide screens without taking keyboard focus', () => {
    measureWorkspace(1080);
    renderWithProviders(<ShoppingPage />);
    const item = screen.getByRole('button', { name: 'View Cake knife & server set' });
    expect(item).toHaveAttribute('aria-pressed', 'true');
    const details = within(screen.getByRole('complementary', { name: 'Cake knife & server set' }));
    expect(details.getByRole('button', { name: 'Close' })).not.toHaveFocus();
  });

  it('shows the four mobile totals and initially opens just the first populated status', async () => {
    measureWorkspace(240);
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(shoppingMetric('Items')).toHaveTextContent('5');
    expect(shoppingMetric('Purchased')).toHaveTextContent('1/5');
    expect(shoppingMetric('Ordered')).toHaveTextContent('2');
    expect(shoppingMetric('Total spent')).toHaveTextContent('$270');
    expect(screen.getByRole('progressbar', { name: 'Purchased' })).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByRole('button', { name: 'To Buy 2' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Purchased 1' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'View Guest favor candles' })).not.toBeInTheDocument();
    const ordered = screen.getByRole('button', { name: 'Ordered 2' });
    await user.click(ordered);
    expect(ordered).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'View Guest favor candles' })).toBeInTheDocument();
    await user.click(ordered);
    expect(screen.queryByRole('button', { name: 'View Guest favor candles' })).not.toBeInTheDocument();
  });

  it('opens matching mobile sections for search and keeps category filters in a sheet', async () => {
    measureWorkspace(240);
    const user = userEvent.setup();
    renderWithProviders(<><ShoppingSearch /><ShoppingPage /></>);

    const search = screen.getByRole('textbox', { name: 'Search shopping' });
    await user.type(search, 'candles');
    expect(screen.getByRole('button', { name: 'Ordered 1' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'View Guest favor candles' })).toBeInTheDocument();
    await user.clear(search);

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const filters = within(screen.getByRole('dialog', { name: 'Filters' }));
    await user.selectOptions(filters.getByRole('combobox', { name: 'Category' }), 'Attire');
    await user.click(filters.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('button', { name: 'Filters 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ordered 0' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'To Buy 2' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('saves a mobile status from item details, focuses the destination, and restores the totals with Undo', async () => {
    measureWorkspace(240);
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);
    const item = () => screen.queryByRole('button', { name: 'View Ring bearer pillow' });
    const progress = () => screen.getByRole('progressbar', { name: 'Purchased' });

    await user.click(item()!);
    const pane = within(screen.getByRole('dialog', { name: 'Ring bearer pillow' }));
    expect(pane.getByRole('link', { name: 'Open product link' })).toBeInTheDocument();
    const status = pane.getByRole('combobox', { name: 'Status' });
    expect(status).toHaveValue('toBuy');
    await user.selectOptions(status, 'purchased');
    expect(shoppingMetric('Total spent')).toHaveTextContent('$270');
    await user.click(pane.getByRole('button', { name: 'Save' }));
    expect(item()).not.toBeInTheDocument();
    expect(shoppingMetric('Total spent')).toHaveTextContent('$302');
    expect(progress()).toHaveAttribute('aria-valuenow', '40');
    const purchased = screen.getByRole('button', { name: 'Purchased 2' });
    await waitFor(() => expect(purchased).toHaveFocus());
    await user.click(purchased);
    expect(item()).toBeInTheDocument();
    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));
    expect(shoppingMetric('Total spent')).toHaveTextContent('$270');
    expect(progress()).toHaveAttribute('aria-valuenow', '20');
    expect(screen.getByRole('button', { name: 'To Buy 2' })).toHaveAttribute('aria-expanded', 'true');
    expect(item()).toBeInTheDocument();
  });

  it('keeps the split detail pane open when Escape closes a stacked Filters or Edit modal', async () => {
    measureWorkspace(1080);
    const user = userEvent.setup();
    renderWithProviders(<><ShoppingPage /><ModalHost /></>);

    expect(screen.getByRole('complementary', { name: 'Cake knife & server set' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    const filtersDialog = screen.getByRole('dialog', { name: 'Filters' });
    await waitFor(() => expect(filtersDialog.contains(document.activeElement)).toBe(true));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument());
    expect(screen.getByRole('complementary', { name: 'Cake knife & server set' })).toBeInTheDocument();

    const pane = within(screen.getByRole('complementary', { name: 'Cake knife & server set' }));
    await user.click(pane.getByRole('button', { name: 'Edit' }));
    const editDialog = screen.getByRole('dialog', { name: 'Update shopping item' });
    await waitFor(() => expect(editDialog.contains(document.activeElement)).toBe(true));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Update shopping item' })).not.toBeInTheDocument());
    expect(screen.getByRole('complementary', { name: 'Cake knife & server set' })).toBeInTheDocument();
  });

  it('keeps search input focus when clearing a search that hid a wide-screen selection', async () => {
    measureWorkspace(1080);
    const user = userEvent.setup();
    renderWithProviders(<><ShoppingSearch /><ShoppingPage /></>);

    await user.click(screen.getByRole('button', { name: 'Ordered 2' }));
    await user.click(screen.getByRole('button', { name: 'View Guest favor candles' }));
    expect(screen.getByRole('complementary', { name: 'Guest favor candles' })).toBeInTheDocument();

    const search = screen.getByRole('textbox', { name: 'Search shopping' });
    await user.click(search);
    await user.type(search, 'String lights');
    expect(screen.getByRole('complementary', { name: 'String lights (10m)' })).toBeInTheDocument();
    expect(search).toHaveFocus();

    await user.clear(search);
    expect(search).toHaveFocus();
    expect(screen.getByRole('complementary', { name: 'Cake knife & server set' })).toBeInTheDocument();
  });

  it('does not pop open a dialog when resizing from wide split mode to narrow mode', async () => {
    const resizeTo = measureWorkspace(1080);
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);

    await user.click(screen.getByRole('button', { name: 'View Ring bearer pillow' }));
    expect(screen.getByRole('complementary', { name: 'Ring bearer pillow' })).toBeInTheDocument();

    resizeTo(750);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('falls back to All categories when the last item in a custom category filter is deleted', async () => {
    measureWorkspace(1080);
    const user = userEvent.setup();
    renderWithProviders(<><CustomCategorySeed /><ShoppingPage /></>);

    await user.click(screen.getByRole('button', { name: 'Add custom category item' }));
    await user.click(screen.getByRole('button', { name: /^Filters/ }));
    const filters = within(screen.getByRole('dialog', { name: 'Filters' }));
    await user.selectOptions(filters.getByRole('combobox', { name: 'Category' }), 'BoutiqueRibbon');
    await user.click(filters.getByRole('button', { name: 'Apply' }));

    const pane = within(screen.getByRole('complementary', { name: 'Silk ribbon' }));
    await user.click(pane.getByRole('button', { name: 'Delete' }));

    expect(screen.queryByText('No shopping items match these filters.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Cake knife & server set' })).toBeInTheDocument();
  });

  it('rounds the purchased progress bar percentage to match shopPct on the dashboard', async () => {
    measureWorkspace(750);
    const user = userEvent.setup();
    renderWithProviders(<><ThreeItemsSeed /><ShoppingPage /></>);

    await user.click(screen.getByRole('button', { name: 'Seed 2 of 3 purchased' }));
    expect(shoppingMetric('Purchased')).toHaveTextContent('2/3');
    expect(screen.getByRole('progressbar', { name: 'Purchased' })).toHaveAttribute('aria-valuenow', '67');
  });
});
