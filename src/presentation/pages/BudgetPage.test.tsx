import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Providers } from '@presentation/app/providers';
import { migrate } from '@infrastructure/persistence/migrate';
import { STORE_KEY } from '@infrastructure/persistence/storeKey';
import { BudgetPage } from './BudgetPage';

/** Read the text value shown under a StatStrip label. */
function statText(label: string): string {
  const cell = screen.getByText(label, { selector: 'span' }).parentElement!;
  return cell.querySelector('span:last-child')!.textContent ?? '';
}

describe('BudgetPage (integration)', () => {
  it('lists finished gift trays under From Gift Trays and includes them in Spent and Paid off', () => {
    const plan = migrate({
      settings: { currency: '$', lang: 'en' },
      wedding: { p1: '', p2: '', date: '', venue: '', budget: 1000, avatar1: '', avatar2: '' },
      budget: [
        { id: 'b1', category: 'Venue', item: 'Deposit', estimated: 200, actual: 200, paid: true },
      ],
      vendors: [
        {
          id: 'v1',
          name: 'Ivy Photo',
          category: 'Photo',
          contact: '',
          phone: '',
          social: '',
          cost: 300,
          items: [],
          status: 'paid',
          deposit: 0,
          notes: '',
        },
      ],
      shopping: [],
      seserahan: [
        {
          id: 't1',
          name: 'Finished Tray',
          category: 'Busana',
          qty: 2,
          cost: 150,
          status: 'finished',
          contents: [],
          url: '',
          image: '',
          notes: '',
        },
        {
          id: 't2',
          name: 'Pending Tray',
          category: 'Busana',
          qty: 1,
          cost: 400,
          status: 'pending',
          contents: [],
          url: '',
          image: '',
          notes: '',
        },
      ],
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(plan));

    render(
      <Providers>
        <BudgetPage />
      </Providers>,
    );

    expect(screen.getByText('From Gift Trays')).toBeInTheDocument();
    expect(screen.getByText('Finished Tray')).toBeInTheDocument();
    expect(screen.queryByText('Pending Tray')).not.toBeInTheDocument();

    // 200 (budget) + 300 (paid vendor) + 150 (finished tray) = 650
    expect(statText('Spent')).toBe('$650');
    expect(statText('Remaining')).toBe('$350');
    expect(statText('Paid off')).toBe('$650');
  });
});
