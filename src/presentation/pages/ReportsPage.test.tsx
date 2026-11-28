import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Providers } from '@presentation/app/providers';
import { migrate } from '@infrastructure/persistence/migrate';
import { STORE_KEY } from '@infrastructure/persistence/storeKey';
import { renderWithProviders } from '../../test/renderWithProviders';
import { ReportsPage } from './ReportsPage';

describe('ReportsPage (integration)', () => {
  it('allows vertical scroll chaining on table containers while keeping horizontal overscroll contained', () => {
    renderWithProviders(<ReportsPage />);

    const regions = screen.getAllByRole('region');
    expect(regions.length).toBeGreaterThan(0);

    for (const region of regions) {
      expect(region.className).toContain('overflow-x-auto');
      expect(region.className).toContain('overscroll-x-contain');
      expect(region.className).not.toContain('overscroll-contain');
      expect(region.closest('section')?.className).not.toContain('break-inside-avoid');
    }

    const bodyRows = document.querySelectorAll('tbody tr');
    expect(bodyRows.length).toBeGreaterThan(0);
    for (const row of bodyRows) {
      expect(row.className).toContain('break-inside-avoid');
    }
  });

  it('prints with a clean document title when partner 2 is empty and restores it afterprint', async () => {
    const user = userEvent.setup();
    const prevTitle = document.title;
    const plan = migrate({
      settings: { currency: '$', lang: 'en' },
      wedding: { p1: 'Ayu', p2: '', date: '', venue: '', budget: 1000, avatar1: '', avatar2: '' },
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(plan));

    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    try {
      render(
        <Providers>
          <ReportsPage />
        </Providers>,
      );

      await user.click(screen.getByRole('button', { name: 'Export PDF' }));

      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(document.title).toBe('Evermore — Ayu Wedding Report');

      window.dispatchEvent(new Event('afterprint'));
      expect(document.title).toBe(prevTitle);
    } finally {
      printSpy.mockRestore();
      document.title = prevTitle;
    }
  });
});
