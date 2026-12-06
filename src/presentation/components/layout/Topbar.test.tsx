import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNav } from '@presentation/state/NavStore';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Topbar } from './Topbar';

describe('Topbar', () => {
  it('renders topbar title and search inputs', () => {
    renderWithProviders(<Topbar />);

    // Dashboard title is shown by default
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: /search/i })).toBeInTheDocument();
  });

  it('leaves the task counts in the overview while keeping Add task in the header', async () => {
    function TasksNav() {
      const { go } = useNav();
      return <button type="button" onClick={() => go('tasks')}>Go to Tasks</button>;
    }

    const user = userEvent.setup();
    renderWithProviders(<><TasksNav /><Topbar /></>);
    await user.click(screen.getByRole('button', { name: 'Go to Tasks' }));

    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add task' })).toBeInTheDocument();
    expect(screen.queryByText(/\d+ open of \d+/)).not.toBeInTheDocument();
  });

  it('toggles mobile search bar on clicking mobile search button', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Topbar />);

    // Mobile search button has accessible label 'Search'
    const searchButtons = screen.getAllByRole('button', { name: 'Search' });
    const mobileSearchBtn = searchButtons[0];
    expect(mobileSearchBtn).toBeInTheDocument();

    await user.click(mobileSearchBtn);

    // Cancel button should appear in the mobile search header
    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    expect(cancelBtn).toBeInTheDocument();

    const searchInput = screen.getByRole('searchbox', { name: /search/i });
    await user.type(searchInput, 'Venue');
    expect(searchInput).toHaveValue('Venue');

    // Click cancel to close
    await user.click(cancelBtn);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    });
  });

  it('renders share buttons for quick collaboration access', () => {
    renderWithProviders(<Topbar />);

    const shareButtons = screen.getAllByRole('button', { name: /share/i });
    expect(shareButtons.length).toBeGreaterThanOrEqual(1);
  });

  it('focuses search input on pressing Command+K or Ctrl+K', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Topbar />);

    const searchInput = screen.getByRole('searchbox', { name: /search/i });
    expect(searchInput).not.toHaveFocus();

    await user.keyboard('{Meta>}k{/Meta}');
    expect(searchInput).toHaveFocus();
  });
});
