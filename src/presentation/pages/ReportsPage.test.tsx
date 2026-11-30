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

  it('shows Gift trays total and Shopping total in the stat strip and Total footer rows in tables', () => {
    const plan = migrate({
      settings: { currency: '$', lang: 'en' },
      wedding: { p1: 'Ayu', p2: 'Budi', date: '', venue: '', budget: 2000, avatar1: '', avatar2: '' },
      budget: [
        { id: 'b1', category: 'Venue', item: 'Hall', estimated: 500, actual: 450, paid: true },
      ],
      vendors: [
        { id: 'v1', name: 'Photo Co', category: 'Photo', contact: '', phone: '', social: '', cost: 600, items: [], status: 'deposit', deposit: 200, notes: '' },
      ],
      seserahan: [
        { id: 't1', name: 'Tray 1', category: 'Busana', qty: 2, cost: 150, status: 'finished', contents: [], url: '', image: '', notes: '' },
        { id: 't2', name: 'Tray 2', category: 'Busana', qty: 1, cost: 250, status: 'pending', contents: [], url: '', image: '', notes: '' },
      ],
      shopping: [
        { id: 's1', name: 'Lights', category: 'Decor', store: 'Shop', price: 40, qty: 3, status: 'purchased', url: '', image: '', notes: '' },
        { id: 's2', name: 'Ribbon', category: 'Decor', store: 'Shop', price: 15, qty: 2, status: 'ordered', url: '', image: '', notes: '' },
      ],
      guests: [
        { id: 'g1', name: 'Guest 1', side: 'p1', invitationType: 'digital', category: 'Family', rsvp: 'attending', pax: 4, phone: '', notes: '', cashAmount: 125.25, transferAmount: 200, giftDescription: 'Espresso set' },
      ],
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(plan));

    render(
      <Providers>
        <ReportsPage />
      </Providers>,
    );

    const statText = (label: string): string => {
      const cell = screen.getByText(label, { selector: 'span' }).parentElement!;
      return cell.querySelector('span:last-child')!.textContent ?? '';
    };

    expect(statText('Gift trays total')).toBe('$400');
    expect(statText('Shopping total')).toBe('$150');
    expect(statText('Guest cash')).toBe('$125.25');
    expect(statText('Guest transfers')).toBe('$200');
    expect(statText('Guest gifts')).toBe('1');

    const footers = document.querySelectorAll('tfoot tr');
    expect(footers.length).toBe(6);

    const sesSection = document.getElementById('report-section-seserahan')?.closest('section');
    const sesFooterCells = Array.from(sesSection!.querySelectorAll('tfoot td')).map((td) => td.textContent);
    expect(sesFooterCells).toEqual(['Total', '', '3', '', '$400', '']);

    const shopSection = document.getElementById('report-section-shopping')?.closest('section');
    const shopFooterCells = Array.from(shopSection!.querySelectorAll('tfoot td')).map((td) => td.textContent);
    expect(shopFooterCells).toEqual(['Total', '', '', '', '5', '$150', '']);

    const guestsSection = document.getElementById('report-section-guests')?.closest('section');
    const guestRowHeader = guestsSection!.querySelector('tbody th[scope="row"]');
    expect(guestRowHeader).toHaveTextContent('Guest 1');
    const guestFooterCells = Array.from(guestsSection!.querySelectorAll('tfoot td')).map((td) => td.textContent);
    expect(guestFooterCells).toEqual(['Total', '', '', '', '', '4', '$125.25', '$200', '', '', '']);
  });
});
