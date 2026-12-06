import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { useNav } from '@presentation/state/NavStore';
import { OverviewCards } from './OverviewCards';

function OverviewHarness() {
  const { page } = useNav();
  return (
    <>
      <OverviewCards />
      <output aria-label="Current page">{page}</output>
    </>
  );
}

describe('OverviewCards', () => {
  it('adds decorative artwork inside the countdown button and keeps its Settings shortcut', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OverviewHarness />);

    const countdown = screen.getByRole('button', { name: /countdown/i });
    const calendar = within(countdown).getByAltText('');
    expect(calendar).toHaveAttribute('src', expect.stringContaining('countdown-calendar.webp'));
    expect(countdown).toHaveClass('[container-type:inline-size]');
    const daysValue = within(countdown).getByText(/days/i);
    expect(daysValue).toHaveClass('whitespace-nowrap');
    expect(daysValue).not.toHaveClass('max-w-[54%]');
    expect(screen.getByText('Shopping')).toBeVisible();

    await user.click(countdown);

    expect(screen.getByLabelText('Current page')).toHaveTextContent('settings');
  });

  it('shows the Guests overview card with invited counts and received contributions and navigates to Guests', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OverviewHarness />);

    const guestsCard = screen.getByRole('button', { name: /guests/i });
    expect(within(guestsCard).getByText('9/14')).toBeInTheDocument();
    expect(within(guestsCard).getByText('16 pax · $750 received')).toBeInTheDocument();

    await user.click(guestsCard);

    expect(screen.getByLabelText('Current page')).toHaveTextContent('guests');
  });

  it.each([
    ['Budget used', 'overview-budget.webp'],
    ['Tasks done', 'goal-timeline-couple.webp'],
    ['Gift Trays', 'overview-seserahan.webp'],
    ['Shopping', 'overview-shopping.webp'],
    ['Guests', 'overview-guests.webp'],
  ])('renders the decorative watermark in the %s card', (label, filename) => {
    renderWithProviders(<OverviewHarness />);

    const card = screen.getByText(label).closest('.rounded-card') as HTMLElement;
    expect(card).toHaveClass('relative', 'overflow-hidden');
    const watermark = within(card).getByAltText('');
    expect(watermark).toHaveAttribute('src', expect.stringContaining(filename));
    expect(watermark).toHaveClass('overview-card-watermark', 'pointer-events-none', 'z-0');
    expect(within(card).queryByRole('img')).not.toBeInTheDocument();
  });
});
