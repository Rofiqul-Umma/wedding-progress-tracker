import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Providers } from '@presentation/app/providers';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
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

  it('displays per-type subtotals in Line Items, From Shopping, From Vendors, and From Gift Trays headers', () => {
    const plan = migrate({
      settings: { currency: '$', lang: 'en' },
      wedding: { p1: '', p2: '', date: '', venue: '', budget: 5000, avatar1: '', avatar2: '' },
      budget: [
        { id: 'b1', category: 'Venue', item: 'Deposit', estimated: 200, actual: 200, paid: true },
        { id: 'b2', category: 'Venue', item: 'Balance', estimated: 300, actual: 350, paid: false },
      ],
      vendors: [
        { id: 'v1', name: 'Ivy Photo', category: 'Photo', contact: '', phone: '', social: '', cost: 300, items: [], status: 'paid', deposit: 0, notes: '' },
        { id: 'v2', name: 'Bloom Floral', category: 'Decor', contact: '', phone: '', social: '', cost: 800, items: [], status: 'deposit', deposit: 150, notes: '' },
      ],
      shopping: [
        { id: 's1', name: 'Candles', category: 'Decor', store: 'Home', price: 25, qty: 4, status: 'purchased', url: '', image: '', notes: '' },
        { id: 's2', name: 'Vases', category: 'Decor', store: 'Home', price: 50, qty: 2, status: 'purchased', url: '', image: '', notes: '' },
      ],
      seserahan: [
        { id: 't1', name: 'Tray A', category: 'Busana', qty: 1, cost: 120, status: 'finished', contents: [], url: '', image: '', notes: '' },
        { id: 't2', name: 'Tray B', category: 'Busana', qty: 1, cost: 80, status: 'finished', contents: [], url: '', image: '', notes: '' },
      ],
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(plan));

    render(
      <Providers>
        <BudgetPage />
      </Providers>,
    );

    const headerTotal = (headingText: string): string => {
      const heading = screen.getByRole('heading', { name: headingText });
      return heading.parentElement?.querySelector('span:last-child')?.textContent ?? '';
    };

    expect(headerTotal('Line Items')).toBe('$550');
    expect(headerTotal('From Shopping')).toBe('$200');
    expect(headerTotal('From Vendors')).toBe('$450');
    expect(headerTotal('From Gift Trays')).toBe('$200');
  });

  it('lists guest contributions in From Guests without altering Spent, Remaining, or Paid off, and previews guest on click', async () => {
    const user = userEvent.setup();
    const plan = migrate({
      settings: { currency: '$', lang: 'en' },
      wedding: { p1: 'Amara', p2: 'Julian', date: '', venue: '', budget: 1000, avatar1: '', avatar2: '' },
      budget: [
        { id: 'b1', category: 'Venue', item: 'Deposit', estimated: 500, actual: 400, paid: true },
      ],
      guests: [
        { id: 'g1', name: 'Taylor Morgan', side: 'p1', invitationType: 'digital', category: 'Family', rsvp: 'attending', pax: 2, cashAmount: 125.25, transferAmount: 200, giftDescription: 'Tea set' },
        { id: 'g2', name: 'Daniel Wu', side: 'p2', invitationType: 'physical', category: 'VIP', rsvp: 'declined', pax: 1, giftDescription: 'Coffee maker' },
      ],
    });
    localStorage.setItem(STORE_KEY, JSON.stringify(plan));

    render(
      <Providers>
        <BudgetPage />
        <PreviewModal />
      </Providers>,
    );

    expect(statText('Spent')).toBe('$400');
    expect(statText('Remaining')).toBe('$600');
    expect(statText('Paid off')).toBe('$400');
    expect(statText('From guests')).toBe('$325.25');

    const guestsHeading = screen.getByRole('heading', { name: 'From Guests' });
    const guestsCard = guestsHeading.closest('.rounded-card') as HTMLElement;
    expect(within(guestsCard).getByText('$125.25')).toBeInTheDocument();
    expect(within(guestsCard).getByText('$200')).toBeInTheDocument();
    expect(within(guestsCard).getByText('2 gifts')).toBeInTheDocument();
    expect(within(guestsCard).getByText('$74.75')).toBeInTheDocument();
    expect(within(guestsCard).getByText('+$325.25')).toBeInTheDocument();

    await user.click(within(guestsCard).getByRole('button', { name: 'View Taylor Morgan' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Taylor Morgan' })).toBeInTheDocument();
    expect(within(dialog).getByText('$125.25')).toBeInTheDocument();
    expect(within(dialog).getByText('Tea set')).toBeInTheDocument();
  });
});
