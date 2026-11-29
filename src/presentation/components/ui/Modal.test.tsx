import { describe, it, expect, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Modal } from './Modal';
import type { FormDescriptor } from '@presentation/components/forms/types';

describe('Modal with unsaved changes guard', () => {
  const createMockForm = (overrides?: Partial<FormDescriptor>): FormDescriptor => ({
    eyebrow: 'Vendor',
    title: 'Add Vendor',
    fields: [
      {
        name: 'name',
        label: 'Name',
        type: 'text',
        value: 'Grand Ballroom',
      },
      {
        name: 'notes',
        label: 'Notes',
        type: 'textarea',
        value: '',
      },
    ],
    submit: vi.fn((): true | string => true),
    ...overrides,
  });

  it('closes directly when no fields are modified', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const form = createMockForm();

    renderWithProviders(<Modal form={form} onClose={onClose} />);

    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    await user.click(cancelBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/discard unsaved changes\?/i)).not.toBeInTheDocument();
  });

  it('prompts confirmation when closing with modified fields', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const form = createMockForm();

    renderWithProviders(<Modal form={form} onClose={onClose} />);

    const input = screen.getByLabelText(/name/i);
    await user.type(input, ' - Downtown');

    // Attempt to close
    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    await user.click(cancelBtn);

    // Prompt should appear
    const confirmHeading = screen.getByText(/discard unsaved changes\?/i);
    expect(confirmHeading).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Confirm dialog has both Cancel and Discard
    const confirmDialog = confirmHeading.closest('[role="dialog"]') as HTMLElement;
    expect(confirmDialog).toBeInTheDocument();

    // Click cancel in the confirm dialog to keep editing
    const keepEditingBtn = within(confirmDialog).getByRole('button', { name: /cancel/i });
    await user.click(keepEditingBtn);

    expect(screen.queryByText(/discard unsaved changes\?/i)).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Now click cancel again and confirm discard
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    const discardDialog = screen.getByText(/discard unsaved changes\?/i).closest('[role="dialog"]') as HTMLElement;
    const discardBtn = within(discardDialog).getByRole('button', { name: /discard/i });
    await user.click(discardBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('submits form values successfully', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const submit = vi.fn((): true | string => true);
    const form = createMockForm({ submit });

    renderWithProviders(<Modal form={form} onClose={onClose} />);

    const saveBtn = screen.getByRole('button', { name: /save/i });
    await user.click(saveBtn);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps #app-shell inert when closing the stacked ConfirmModal over Modal', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const form = createMockForm();

    renderWithProviders(
      <>
        <div id="app-shell">Background Shell</div>
        <Modal form={form} onClose={onClose} />
      </>,
    );

    const appShell = document.getElementById('app-shell') as HTMLElement;
    expect(appShell).toHaveAttribute('inert');

    await user.type(screen.getByLabelText(/name/i), ' Edited');
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    const discardHeading = screen.getByText(/discard unsaved changes\?/i);
    const confirmDialog = discardHeading.closest('[role="dialog"]') as HTMLElement;
    expect(appShell).toHaveAttribute('inert');

    // Keep editing: closes ConfirmModal, keeps Modal open and #app-shell still inert
    await user.click(within(confirmDialog).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByText(/discard unsaved changes\?/i)).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(appShell).toHaveAttribute('inert');
  });

  it('does not submit the modal form when pressing Enter on a button inside the form body', () => {
    const onClose = vi.fn();
    const submit = vi.fn((): true | string => true);
    const form = createMockForm({
      fields: [
        { name: 'name', label: 'Name', type: 'text', value: 'Grand Ballroom' },
        { name: 'icon', label: 'Icon', type: 'icon', value: 'church' },
      ],
      submit,
    });

    renderWithProviders(<Modal form={form} onClose={onClose} />);

    const dialog = screen.getByRole('dialog');
    const iconToggle = within(dialog)
      .getAllByRole('button')
      .find((b) => b.getAttribute('type') === 'button' && !/cancel/i.test(b.textContent ?? ''));
    expect(iconToggle).toBeDefined();
    iconToggle!.focus();
    fireEvent.keyDown(iconToggle!, { key: 'Enter', bubbles: true });

    expect(submit).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
