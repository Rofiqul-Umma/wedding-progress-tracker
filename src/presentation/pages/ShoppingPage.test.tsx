import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { ShoppingPage } from './ShoppingPage';

describe('ShoppingPage (sorting & status order)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to last-status-changed first when cycling an item status', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);

    // In seed(), Ordered has: "Guest favor candles" ($320) and "Table numbers (1–15)" ($45).
    // Filter to Ordered so all visible rows belong to Ordered.
    await user.click(screen.getByRole('button', { name: /^Ordered\b/i }));

    // Cycle "Guest favor candles" -> Purchased, then cycle "Table numbers (1–15)" -> Purchased.
    await user.click(
      screen.getByRole('button', { name: /Guest favor candles status: Ordered/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /Table numbers \(1–15\) status: Ordered/i }),
    );

    // Switch to Purchased filter: "Table numbers (1–15)" was changed most recently so it is at index 0.
    await user.click(screen.getByRole('button', { name: /^Purchased\b/i }));

    await waitFor(() => {
      const headings = screen.getAllByText(
        /^(Table numbers \(1–15\)|Guest favor candles|String lights \(10m\))$/,
      );
      expect(headings.map((el) => el.textContent)).toEqual([
        'Table numbers (1–15)',
        'Guest favor candles',
        'String lights (10m)',
      ]);
    });
  });

  it('sorts shopping items ascending and descending by name and price', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShoppingPage />);

    // Filter to To Buy: "Cake knife & server set" ($28) and "Ring bearer pillow" ($32).
    await user.click(screen.getByRole('button', { name: /^To Buy\b/i }));

    const sortSelect = screen.getByRole('combobox', { name: 'Sort' });
    const rowNames = () =>
      screen
        .getAllByText(/^(Cake knife & server set|Ring bearer pillow)$/)
        .map((el) => el.textContent);

    await user.selectOptions(sortSelect, 'name-desc');
    expect(rowNames()).toEqual(['Ring bearer pillow', 'Cake knife & server set']);

    await user.selectOptions(sortSelect, 'name-asc');
    expect(rowNames()).toEqual(['Cake knife & server set', 'Ring bearer pillow']);

    await user.selectOptions(sortSelect, 'price-desc');
    expect(rowNames()).toEqual(['Ring bearer pillow', 'Cake knife & server set']);

    await user.selectOptions(sortSelect, 'price-asc');
    expect(rowNames()).toEqual(['Cake knife & server set', 'Ring bearer pillow']);
  });
});
