import { describe, it, expect } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Providers } from '@presentation/app/providers';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
import { Modal } from '@presentation/components/ui/Modal';
import { useUi } from '@presentation/state/UiStore';
import { seed } from '@infrastructure/persistence/seed';
import { STORE_KEY } from '@infrastructure/persistence/storeKey';
import { renderWithProviders } from '../../test/renderWithProviders';
import { GuestsPage } from './GuestsPage';

describe('GuestsPage (integration)', () => {
  it('renders guest cards and stat strip from seed data', () => {
    renderWithProviders(<GuestsPage />);

    expect(screen.getByText('Sofia & David Rossi')).toBeInTheDocument();
    expect(screen.getByText('Liam & Chloe Bennett')).toBeInTheDocument();
    expect(screen.getByText('Marcus Vance')).toBeInTheDocument();
    expect(screen.getByText('Aunt Beatrice')).toBeInTheDocument();
    expect(screen.getByText('Daniel Wu')).toBeInTheDocument();
  });

  it('renders empty state when there are no guests and loads sample guests on click', async () => {
    const user = userEvent.setup();
    const planWithoutGuests = { ...seed(), guests: [] };
    localStorage.setItem(STORE_KEY, JSON.stringify(planWithoutGuests));
    render(
      <Providers>
        <GuestsPage />
      </Providers>,
    );

    expect(screen.getByText('No guests yet')).toBeInTheDocument();
    const loadBtn = screen.getByRole('button', { name: 'Load sample guests' });
    expect(loadBtn).toBeInTheDocument();

    await user.click(loadBtn);

    await waitFor(() => {
      expect(screen.getByText('Sofia & David Rossi')).toBeInTheDocument();
    });
  });

  it('cycles a guest RSVP status on chip click', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GuestsPage />);

    // Marcus Vance starts as 'declined' (Not Invited)
    const marcusChip = screen.getByRole('button', {
      name: /Marcus Vance RSVP: Not Invited/i,
    });
    expect(marcusChip).toBeInTheDocument();

    await user.click(marcusChip);

    // declined -> attending (Invited)
    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /Marcus Vance RSVP: Invited/i,
        }),
      ).toBeInTheDocument();
    });
  });

  it('deleting a guest shows an Undo toast that restores them', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GuestsPage />);

    expect(screen.getByText('Aunt Beatrice')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Delete Aunt Beatrice' }),
    );

    await waitFor(() =>
      expect(screen.queryByText('Aunt Beatrice')).not.toBeInTheDocument(),
    );

    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('removed');
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));

    await waitFor(() =>
      expect(screen.getByText('Aunt Beatrice')).toBeInTheDocument(),
    );
  });

  it('filters guests using the segmented filter tabs', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GuestsPage />);

    // Click 'Not Invited' filter tab (which shows label + count badge "Not Invited 5")
    const declinedTab = screen.getByRole('button', { name: /^Not Invited\s+5$/i });
    await user.click(declinedTab);

    // Daniel Wu, Elena Rostova, and Marcus Vance should be visible
    expect(screen.getByText('Daniel Wu')).toBeInTheDocument();
    expect(screen.getByText('Elena Rostova')).toBeInTheDocument();
    expect(screen.getByText('Marcus Vance')).toBeInTheDocument();
    expect(screen.queryByText('Sofia & David Rossi')).not.toBeInTheDocument();
  });

  it('groups guests by Bride 1 (p1) and Bride 2 (p2) and filters by side', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GuestsPage />);

    // Both Bride 1 (Amara) and Bride 2 (Julian) group sections are shown
    const p1Section = screen.getByRole('region', { name: 'Amara' });
    const p2Section = screen.getByRole('region', { name: 'Julian' });
    expect(within(p1Section).getByText('Sofia & David Rossi')).toBeInTheDocument();
    expect(within(p2Section).getByText('Liam & Chloe Bennett')).toBeInTheDocument();

    // Filter to Bride 2 (Julian) only
    const p2Tab = screen.getByRole('button', { name: /^Julian\s+5$/i });
    await user.click(p2Tab);

    expect(screen.getByText('Liam & Chloe Bennett')).toBeInTheDocument();
    expect(screen.getByText('Bambang & Siti Rahayu')).toBeInTheDocument();
    expect(screen.queryByText('Sofia & David Rossi')).not.toBeInTheDocument();
  });

  it('filters guests by category', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GuestsPage />);

    const catSelect = screen.getByRole('combobox', { name: 'Filter by category' });
    await user.selectOptions(catSelect, 'Keluarga');

    expect(screen.getByText('Sofia & David Rossi')).toBeInTheDocument();
    expect(screen.getByText('Aunt Beatrice')).toBeInTheDocument();
    expect(screen.getByText('Bambang & Siti Rahayu')).toBeInTheDocument();
    expect(screen.queryByText('Liam & Chloe Bennett')).not.toBeInTheDocument();
    expect(screen.queryByText('Marcus Vance')).not.toBeInTheDocument();
  });

  it('filters guests by invitation type (digital or physical)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<GuestsPage />);

    const invSelect = screen.getByRole('combobox', {
      name: 'Filter by invitation type',
    });
    await user.selectOptions(invSelect, 'physical');

    expect(screen.getByText('Sofia & David Rossi')).toBeInTheDocument();
    expect(screen.getByText('Dr. Robert Chang')).toBeInTheDocument();
    expect(screen.queryByText('Liam & Chloe Bennett')).not.toBeInTheDocument();
    expect(screen.queryByText('Marcus Vance')).not.toBeInTheDocument();
  });

  it('opens read-only guest preview first when clicking a guest row, then transitions to edit on Edit click', async () => {
    const user = userEvent.setup();
    function GuestsWithModals() {
      const { form, closeForm } = useUi();
      return (
        <>
          <GuestsPage />
          <PreviewModal />
          {form && <Modal form={form} onClose={closeForm} />}
        </>
      );
    }

    renderWithProviders(<GuestsWithModals />);

    await user.click(screen.getByRole('button', { name: 'View Sofia & David Rossi' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Sofia & David Rossi' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Update guest' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Edit' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Update guest' })).toBeInTheDocument();
    });
  });
});

