import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { Task } from '@domain/entities/types';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
import { DashboardPage } from '@presentation/pages/DashboardPage';
import { usePlan } from '@presentation/state/PlanStore';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { DashboardTaskDetail, TaskDetail } from './TaskDetail';

afterEach(() => {
  vi.restoreAllMocks();
});

it('renders dashboard countdown without duplicating the couple illustration footer', () => {
  const task: Task = {
    id: 'invitations', title: 'Send wedding invitations', due: '',
    done: false, cat: 'Stationery', created: '13:40',
  };
  renderWithProviders(<DashboardTaskDetail task={task} />);

  const panel = within(screen.getByRole('complementary'));
  expect(panel.getByText('Send wedding invitations')).toBeInTheDocument();
  expect(panel.getByText('Countdown')).toBeInTheDocument();
  expect(panel.queryByAltText('')).not.toBeInTheDocument();
});

it('shows empty state cleanly when there is no selected goal', () => {
  renderWithProviders(<DashboardTaskDetail task={undefined} />);

  const panel = within(screen.getByRole('complementary'));
  expect(panel.getByText('No task to show yet.')).toBeInTheDocument();
  expect(panel.queryByAltText('')).not.toBeInTheDocument();
});

it('shows clamped rich description in Goal Detail while keeping dashboard status and countdown', async () => {
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('goal-detail-desc-clamped') && this.textContent?.includes('Line 4') ? 120 : 0;
  });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('goal-detail-desc-clamped') ? 60 : 120;
  });

  const task: Task = {
    id: 'invitations', title: 'Send wedding invitations', due: '',
    done: false, cat: 'Stationery', created: '13:40',
  };
  const describedTask: Task = {
    ...task,
    inProgress: true,
    description: 'Confirm the **guest addresses**.\n==Check the postage.==\n- [ ] Buy stamps',
  };
  const longTask: Task = {
    ...describedTask,
    id: 'long-task',
    description: 'Line 1\nLine 2\nLine 3\nLine 4',
  };
  const doneTask: Task = { ...describedTask, done: true };
  const edit = () => {};
  const user = userEvent.setup();
  renderWithProviders(
    <>
      <section aria-label="Goal without description">
        <TaskDetail variant="dashboard" task={task} onEdit={edit} />
      </section>
      <section aria-label="Goal with description">
        <TaskDetail variant="dashboard" task={describedTask} onEdit={edit} />
      </section>
      <section aria-label="Goal with long description">
        <TaskDetail variant="dashboard" task={longTask} onEdit={edit} />
      </section>
      <section aria-label="Goal completed">
        <TaskDetail variant="dashboard" task={doneTask} onEdit={edit} />
      </section>
      <section aria-label="Task preview">
        <TaskDetail variant="preview" task={describedTask} />
      </section>
    </>,
  );

  const withoutDesc = within(screen.getByRole('region', { name: 'Goal without description' }));
  expect(withoutDesc.queryByText('Description')).not.toBeInTheDocument();

  const described = within(screen.getByRole('region', { name: 'Goal with description' }));
  expect(described.getByText('On progress')).toBeInTheDocument();
  expect(described.getByText('Countdown')).toBeInTheDocument();
  expect(described.getByText('Description')).toBeInTheDocument();
  const strongEl = described.getByText('guest addresses');
  expect(strongEl.tagName).toBe('STRONG');
  expect(described.getByText('Check the postage.').tagName).toBe('MARK');
  expect(described.getByRole('checkbox', { name: /Buy stamps/ })).toBeInTheDocument();
  expect(strongEl.closest('.goal-detail-desc-clamped')).not.toBeNull();
  expect(described.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();

  const longSection = within(screen.getByRole('region', { name: 'Goal with long description' }));
  const longPara = longSection.getByText(/Line 1/);
  expect(longPara.closest('.goal-detail-desc-clamped')).not.toBeNull();
  const toggle = longSection.getByRole('button', { name: 'Show more' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await user.click(toggle);
  expect(longPara.closest('.goal-detail-desc-clamped')).toBeNull();
  expect(longSection.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
  await user.click(longSection.getByRole('button', { name: 'Show less' }));
  expect(longPara.closest('.goal-detail-desc-clamped')).not.toBeNull();
  expect(longSection.getByRole('button', { name: 'Show more' })).toHaveAttribute('aria-expanded', 'false');

  const completed = within(screen.getByRole('region', { name: 'Goal completed' }));
  expect(completed.getAllByText('Completed')).toHaveLength(2);
  expect(completed.getByText('Description')).toBeInTheDocument();

  const preview = within(screen.getByRole('region', { name: 'Task preview' }));
  expect(preview.getByText('In progress')).toBeInTheDocument();
  const previewStrong = preview.getByText('guest addresses');
  expect(previewStrong.tagName).toBe('STRONG');
  expect(previewStrong.closest('.goal-detail-desc-clamped')).toBeNull();
});

it('shows stripped description snippet on mobile Goal Timeline and formatted Goal Detail in preview', async () => {
  const originalMatchMedia = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...originalMatchMedia(query),
    matches: query === '(max-width: 1040px)',
    media: query,
  }));

  function MobileGoalTimelineHarness() {
    const { setState } = usePlan();
    return (
      <>
        <button
          type="button"
          onClick={() =>
            setState((s) => ({
              ...s,
              tasks: s.tasks.map((task) =>
                task.title === 'Book catering tasting'
                  ? {
                      ...task,
                      inProgress: true,
                      description: '**Confirm** guest addresses.\nCheck postage.',
                    }
                  : task,
              ),
            }))
          }
        >
          seed-task
        </button>
        <DashboardPage />
        <PreviewModal />
      </>
    );
  }

  const user = userEvent.setup();
  renderWithProviders(<MobileGoalTimelineHarness />);

  await user.click(screen.getByRole('button', { name: 'seed-task' }));
  const row = screen.getByRole('button', { name: /Book catering tasting/ });
  expect(within(row).getByText('Confirm guest addresses. Check postage.')).toBeInTheDocument();

  await user.click(row);

  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Goal Detail')).toBeInTheDocument();
  expect(dialog.getByText('On progress')).toBeInTheDocument();
  expect(dialog.getByText('Countdown')).toBeInTheDocument();
  expect(dialog.getByText('Description')).toBeInTheDocument();
  const dialogStrong = dialog.getByText('Confirm');
  expect(dialogStrong.tagName).toBe('STRONG');
  expect(dialogStrong.closest('.goal-detail-desc-clamped')).not.toBeNull();
  expect(dialog.queryByText('In progress')).not.toBeInTheDocument();
});
