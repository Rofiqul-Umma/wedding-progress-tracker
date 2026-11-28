import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/renderWithProviders';
import { ShareModal } from './ShareModal';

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
});
