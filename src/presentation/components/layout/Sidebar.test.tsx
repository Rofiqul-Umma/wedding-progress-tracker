import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Sidebar, SidebarContent } from './Sidebar';

describe('Sidebar', () => {
  it('renders navigation pages and branding', () => {
    renderWithProviders(<Sidebar />);
    const brand = screen.getByText('Evermore');
    expect(brand).toBeVisible();
    expect(brand.parentElement?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: /goal timeline/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /vendors/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /budget/i })).toBeInTheDocument();
  });

  it('provides Share and Settings buttons and calls onNavigate callback', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    renderWithProviders(<SidebarContent onNavigate={onNavigate} />);

    expect(screen.getByText('Evermore')).toBeVisible();
    const shareBtn = screen.getByRole('button', { name: /^share$/i });
    expect(shareBtn).toBeInTheDocument();
    await user.click(shareBtn);
    expect(onNavigate).toHaveBeenCalledTimes(1);

    const settingsBtn = screen.getByRole('button', { name: /^settings$/i });
    expect(settingsBtn).toBeInTheDocument();
    await user.click(settingsBtn);
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });
});
