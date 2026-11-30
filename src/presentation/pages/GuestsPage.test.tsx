import { describe, it, expect } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sidebar } from '@presentation/components/layout/Sidebar';
import { Topbar } from '@presentation/components/layout/Topbar';
import { Providers } from '@presentation/app/providers';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
import { Modal } from '@presentation/components/ui/Modal';
import { useUi } from '@presentation/state/UiStore';
import { seed } from '@infrastructure/persistence/seed';
import { LocalStoragePlanRepository } from '@infrastructure/persistence/LocalStoragePlanRepository';
import { STORE_KEY } from '@infrastructure/persistence/storeKey';
import { renderWithProviders } from '../../test/renderWithProviders';
import { GuestsPage } from './GuestsPage';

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

  it('shows only selected contribution fields and clears a contribution when deselected and saved', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <Sidebar />
        <Topbar />
        <GuestsWithModals />
      </>,
    );

    await user.click(screen.getByRole('button', { name: /^Guest List\b/ }));
    await user.click(screen.getByRole('button', { name: 'Add guest' }));

    const form = within(screen.getByRole('dialog'));
    expect(form.queryByRole('spinbutton', { name: 'Cash amount (USD)' })).not.toBeInTheDocument();
    expect(form.queryByRole('spinbutton', { name: 'Bank transfer amount (USD)' })).not.toBeInTheDocument();
    expect(form.queryByRole('textbox', { name: 'Gift description' })).not.toBeInTheDocument();

    await user.click(form.getByRole('checkbox', { name: 'Record cash' }));
    const cash = form.getByRole('spinbutton', { name: 'Cash amount (USD)' });
    expect(form.queryByRole('spinbutton', { name: 'Bank transfer amount (USD)' })).not.toBeInTheDocument();
    expect(form.queryByRole('textbox', { name: 'Gift description' })).not.toBeInTheDocument();
    await user.type(form.getByRole('textbox', { name: 'Full name' }), 'Taylor Morgan');
    await user.type(cash, '-25');
    await user.click(form.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('status')).toHaveTextContent('Enter valid, non-negative amounts');
    expect(screen.getByRole('heading', { name: 'Add a guest' })).toBeInTheDocument();

    await user.clear(cash);
    await user.type(cash, '125.25');
    await user.click(form.getByRole('checkbox', { name: 'Record bank transfer' }));
    await user.type(form.getByRole('spinbutton', { name: 'Bank transfer amount (USD)' }), '200');
    await user.click(form.getByRole('checkbox', { name: 'Record a gift' }));
    await user.type(form.getByRole('textbox', { name: 'Gift description' }), 'Dinnerware set');
    await user.click(form.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('Cash: $125.25')).toBeInTheDocument();
    expect(screen.getByText('Bank transfer: $200')).toBeInTheDocument();
    expect(screen.getByText('Gift: Dinnerware set')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View Taylor Morgan' }));
    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText('$125.25')).toBeInTheDocument();
    expect(preview.getByText('$200')).toBeInTheDocument();
    expect(preview.getByText('Dinnerware set')).toBeInTheDocument();
    await user.click(preview.getByRole('button', { name: 'Edit' }));

    const edit = within(screen.getByRole('dialog'));
    expect(edit.getByRole('checkbox', { name: 'Record cash' })).toBeChecked();
    expect(edit.getByRole('checkbox', { name: 'Record bank transfer' })).toBeChecked();
    expect(edit.getByRole('checkbox', { name: 'Record a gift' })).toBeChecked();
    expect(edit.getByRole('spinbutton', { name: 'Bank transfer amount (USD)' })).toHaveValue(200);
    expect(edit.getByRole('spinbutton', { name: 'Cash amount (USD)' })).toHaveValue(125.25);
    expect(edit.getByRole('textbox', { name: 'Gift description' })).toHaveValue('Dinnerware set');
    await user.click(edit.getByRole('checkbox', { name: 'Record bank transfer' }));
    expect(edit.queryByRole('spinbutton', { name: 'Bank transfer amount (USD)' })).not.toBeInTheDocument();
    await user.click(edit.getByRole('button', { name: 'Save' }));

    expect(screen.queryByText('Bank transfer: $200')).not.toBeInTheDocument();
    const plan = new LocalStoragePlanRepository().load();
    expect(plan.guests.find((guest) => guest.name === 'Taylor Morgan')).toMatchObject({
      cashAmount: 125.25,
      transferAmount: 0,
      giftDescription: 'Dinnerware set',
    });
  });

  it('shows contribution stats in StatStrip and Topbar, filters by contribution type, and exposes accessible form semantics', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <Sidebar />
        <Topbar />
        <GuestsWithModals />
      </>,
    );

    await user.click(screen.getByRole('button', { name: /^Guest List\b/ }));

    expect(screen.getByText(/\$750 received/)).toBeInTheDocument();
    expect(screen.getByText('Received')).toBeInTheDocument();
    expect(screen.getByText('$750')).toBeInTheDocument();

    const contribSelect = screen.getByRole('combobox', { name: 'Filter by contribution' });
    await user.selectOptions(contribSelect, 'cash');
    expect(screen.getByText('Sofia & David Rossi')).toBeInTheDocument();
    expect(screen.queryByText('Dr. Robert Chang')).not.toBeInTheDocument();
    expect(screen.queryByText('Daniel Wu')).not.toBeInTheDocument();

    await user.selectOptions(contribSelect, 'gift');
    expect(screen.getByText('Daniel Wu')).toBeInTheDocument();
    expect(screen.queryByText('Sofia & David Rossi')).not.toBeInTheDocument();

    await user.selectOptions(contribSelect, 'all');

    const searchBox = screen.getByRole('searchbox', { name: /search/i });
    await user.type(searchBox, 'espresso');
    expect(screen.getByText('Daniel Wu')).toBeInTheDocument();
    expect(screen.queryByText('Sofia & David Rossi')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add guest' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('group', { name: 'Contributions & gifts' })).toBeInTheDocument();
    const nameInput = dialog.getByRole('textbox', { name: 'Full name' });
    expect(nameInput).toHaveAttribute('aria-invalid', 'false');
    const cashCheckbox = dialog.getByRole('checkbox', { name: 'Record cash' });
    expect(cashCheckbox).toHaveAttribute('aria-expanded', 'false');
    expect(cashCheckbox).not.toHaveAttribute('aria-controls');

    await user.click(cashCheckbox);
    expect(cashCheckbox).toHaveAttribute('aria-expanded', 'true');
    expect(cashCheckbox).toHaveAttribute('aria-controls', 'f-cashAmount');
  });
});

