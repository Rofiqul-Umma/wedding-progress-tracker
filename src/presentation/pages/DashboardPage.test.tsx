import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNav } from '@presentation/state/NavStore';
import { usePlan } from '@presentation/state/PlanStore';
import { useUi } from '@presentation/state/UiStore';
import { renderWithProviders } from '../../test/renderWithProviders';
import { DashboardPage } from './DashboardPage';

function DashboardHarness() {
  const { page, setSearch } = useNav();
  const { setState } = usePlan();
  const { preview } = useUi();

  return (
    <>
      <input aria-label="Planner search" onChange={(event) => setSearch(event.target.value)} />
      <button
        type="button"
        onClick={() => setState((plan) => ({ ...plan, tasks: [...plan.tasks].reverse() }))}
      >
        Reverse task order
      </button>
      <output aria-label="Active page">{page}</output>
      <output aria-label="Open preview">{preview?.kind}</output>
      <DashboardPage />
    </>
  );
}

describe('DashboardPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the couple, decorative artwork and all four planner metrics', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardHarness />);

    const hero = screen.getByRole('region', { name: 'Amara & Julian' });
    expect(hero.querySelector('img')).toHaveAttribute('alt', '');
    for (const label of ['Budget used', 'Tasks done', 'Gift Trays', 'Shopping']) {
      expect(screen.getByText(label)).toBeVisible();
    }
    await user.click(within(hero).getByRole('button', { name: /days? to go/i }));
    expect(screen.getByLabelText('Active page')).toHaveTextContent('settings');
  });

  it('orders upcoming tasks by date while keeping completed tasks separate', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardHarness />);

    await user.click(screen.getByRole('button', { name: 'Reverse task order' }));
    const upcoming = screen.getByRole('region', { name: 'Next up' });
    const completed = screen.getByRole('region', { name: 'Completed' });
    expect(within(upcoming).getAllByRole('button')[1]).toHaveTextContent('Book catering tasting');
    expect(within(completed).getByRole('button', { name: /send save-the-dates/i })).toBeVisible();
    await user.click(within(upcoming).getByRole('button', { name: 'View all tasks' }));
    expect(screen.getByLabelText('Active page')).toHaveTextContent('tasks');
  });

  it('keeps the detail panel and selection aligned with filtered results', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DashboardHarness />);

    const search = screen.getByRole('textbox', { name: 'Planner search' });
    await user.type(search, 'wedding bands');
    const nextUp = screen.getByRole('region', { name: 'Next up' });
    expect(within(nextUp).getByRole('button', { name: /order wedding bands/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const detail = screen.getByRole('complementary', { name: 'Goal Detail', hidden: true });
    expect(within(detail).getByText('Order wedding bands')).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'no matching task');
    expect(screen.getByText(/no tasks match/i)).toBeVisible();
  });

  it('opens a task preview on narrow screens', async () => {
    const originalMatchMedia = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...originalMatchMedia(query),
      matches: query === '(width < 1041px)',
    }));
    const user = userEvent.setup();
    renderWithProviders(<DashboardHarness />);

    await user.click(screen.getByRole('button', { name: /order wedding bands/i }));
    expect(screen.getByLabelText('Open preview')).toHaveTextContent('task');
  });
});
