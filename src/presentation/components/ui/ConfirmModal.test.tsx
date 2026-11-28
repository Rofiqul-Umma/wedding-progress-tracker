import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { ConfirmModal } from './ConfirmModal';

describe('ConfirmModal', () => {
  it('renders nothing when open is false', () => {
    renderWithProviders(
      <ConfirmModal
        open={false}
        title="Delete Item"
        message="Are you sure?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.queryByText('Delete Item')).not.toBeInTheDocument();
  });

  it('renders title, message and triggers onConfirm and onCancel', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    renderWithProviders(
      <ConfirmModal
        open={true}
        title="Clear All Data"
        message="This action will delete all data on this device."
        confirmLabel="Yes, Clear"
        cancelLabel="Keep Data"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText('Clear All Data')).toBeInTheDocument();
    expect(screen.getByText('This action will delete all data on this device.')).toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', { name: 'Keep Data' });
    const confirmBtn = screen.getByRole('button', { name: 'Yes, Clear' });

    expect(cancelBtn).toBeInTheDocument();
    expect(confirmBtn).toBeInTheDocument();

    await user.click(cancelBtn);
    expect(onCancel).toHaveBeenCalledTimes(1);

    await user.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
