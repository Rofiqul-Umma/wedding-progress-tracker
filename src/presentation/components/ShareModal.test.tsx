import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { ShareModal } from './ShareModal';
import { ModalShell } from './ui/ModalShell';

describe('ShareModal', () => {
  it('renders create share link view when not in a room', () => {
    renderWithProviders(<ShareModal onClose={vi.fn()} />);

    // Collaboration title and create share link button are rendered
    expect(
      screen.getByRole('heading', { name: /plan together with your partner|collaborate in real-time/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create share link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /join room/i })).toBeInTheDocument();
  });

  it('allows closing via the close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    renderWithProviders(<ShareModal onClose={onClose} />);

    const closeBtn = screen.getByRole('button', { name: /close/i });
    await user.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it('renders both Invite by email and Anyone with link collaboration tabs and switches cleanly', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ShareModal onClose={vi.fn()} />);

    const emailTab = screen.getByRole('button', { name: /invite by email/i });
    const linkTab = screen.getByRole('button', { name: /anyone with link/i });
    expect(emailTab).toBeInTheDocument();
    expect(linkTab).toBeInTheDocument();

    await user.click(emailTab);
    expect(
      screen.getByText(/sign in with google to invite specific people by email/i),
    ).toBeInTheDocument();

    await user.click(linkTab);
    expect(screen.getByRole('button', { name: /create share link/i })).toBeInTheDocument();
  });

  it('applies horizontal and bottom safe-area insets to bottom-sheet modals on curved-edge phones', () => {
    renderWithProviders(
      <ModalShell onClose={vi.fn()} ariaLabel="Mobile Safe Sheet">
        <div>Content</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /mobile safe sheet/i });
    expect(dialog.className).toContain('max-[560px]:pl-[var(--sa-left)]');
    expect(dialog.className).toContain('max-[560px]:pr-[var(--sa-right)]');
    expect(dialog.className).toContain('max-[560px]:pb-[var(--sa-bottom)]');
  });
});
