import type { ReactElement } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Task } from '@domain/entities/types';
import { addDaysLocal, toLocalISODate } from '@domain/services/schedule';
import { seed } from '@infrastructure/persistence/seed';
import { planRepository } from '@infrastructure/persistence/LocalStoragePlanRepository';
import { Providers } from '@presentation/app/providers';
import { Modal } from '@presentation/components/ui/Modal';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
import { useNav } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { renderWithProviders } from '../../test/renderWithProviders';
import { TasksPage } from './TasksPage';

function renderWithTasks(tasks: Task[], ui: ReactElement) {
  planRepository.save({ ...seed(), tasks });
  return render(<Providers>{ui}</Providers>);
}

/** Read the numeric value shown under a StatStrip label. */
function stat(label: string): number {
  const cell = screen.getByText(label, { selector: 'span' }).parentElement!;
  const value = cell.querySelector('span:last-child')!.textContent ?? '';
  return Number(value);
}

function TaskSearch() {
  const { search, setSearch } = useNav();
  return <input aria-label="Search tasks" value={search} onChange={(event) => setSearch(event.target.value)} />;
}

function ActiveTaskForm() {
  const { form, closeForm } = useUi();
  return form && <Modal form={form} onClose={closeForm} />;
}

function measureWorkspace(width: number) {
  const measure = HTMLElement.prototype.getBoundingClientRect;
  return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('tasks-workspace')
      ? new DOMRect(0, 0, width, 0)
      : measure.call(this);
  });
}

describe('TasksPage (integration)', () => {
  it('toggling a task updates the open count and shows a toast', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);

    const before = stat('Open');
    await user.click(
      screen.getByRole('button', {
        name: 'Mark task complete: Book catering tasting',
      }),
    );

    await waitFor(() => expect(stat('Open')).toBe(before - 1));
    expect(screen.getByRole('status')).toHaveTextContent('Task complete');
  });

  it('deleting a task shows an Undo toast that restores it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);

    expect(screen.getByText('Order wedding bands')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Delete Order wedding bands' }),
    );

    await waitFor(() =>
      expect(screen.queryByText('Order wedding bands')).not.toBeInTheDocument(),
    );

    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('removed');
    expect(toast).not.toHaveClass('pointer-events-none');
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));

    await waitFor(() =>
      expect(screen.getByText('Order wedding bands')).toBeInTheDocument(),
    );
  });

  it('filters tasks by category', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);

    const catSelect = screen.getByRole('combobox', { name: 'Filter by category' });
    await user.selectOptions(catSelect, 'Stationery');

    expect(screen.getByText('Send save-the-dates')).toBeInTheDocument();
    expect(screen.getByText('Send formal invitations')).toBeInTheDocument();
    expect(screen.queryByText('Order wedding bands')).not.toBeInTheDocument();
  });

  it('remembers the view locally and carries search and category filters across views', async () => {
    const user = userEvent.setup();
    const page = renderWithProviders(<><TaskSearch /><TasksPage /></>);

    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
    const category = screen.getByRole('combobox', { name: 'Filter by category' });
    await user.selectOptions(category, 'Stationery');
    await user.type(screen.getByRole('textbox', { name: 'Search tasks' }), 'formal');
    await user.click(screen.getByRole('button', { name: 'Board' }));

    expect(category).toHaveValue('Stationery');
    expect(screen.getByRole('region', { name: 'To do 1' })).toHaveTextContent('Send formal invitations');
    expect(screen.getByRole('region', { name: 'In progress 0' })).toBeInTheDocument();
    expect(screen.queryByText('Send save-the-dates')).not.toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Search tasks' }), ' xyz');
    expect(screen.getByText('No tasks match this filter.')).toBeInTheDocument();
    expect(screen.getAllByRole('region')).toHaveLength(3);

    page.unmount();
    renderWithProviders(<TasksPage />);
    expect(screen.getByRole('button', { name: 'Board' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('moves a task by keyboard, focuses its destination, and shares completion with List', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);
    const openBefore = stat('Open');
    await user.click(screen.getByRole('button', { name: 'Board' }));
    const moveName = 'Move Book catering tasting to another stage';

    screen.getByRole('button', { name: moveName }).focus();
    await user.keyboard('{Enter}{Tab}');
    expect(screen.getByRole('button', { name: 'In progress' })).toHaveFocus();
    await user.keyboard('{Enter}');

    const progressed = within(screen.getByRole('region', { name: 'In progress 1' }));
    expect(progressed.getByRole('button', { name: moveName })).toHaveFocus();
    expect(stat('Open')).toBe(openBefore);
    expect(screen.getByRole('status')).toHaveTextContent('Moved “Book catering tasting” to In progress.');
    expect(screen.getByRole('status')).toHaveClass('pointer-events-none');

    await user.keyboard('{Enter}{Tab}{Tab}{Enter}');
    expect(within(screen.getByRole('region', { name: /^Done / })).getByText('Book catering tasting')).toBeInTheDocument();
    expect(stat('Open')).toBe(openBefore - 1);

    await user.click(screen.getByRole('button', { name: 'List' }));
    await user.click(screen.getByRole('button', { name: 'Mark task as to-do: Book catering tasting' }));
    await user.click(screen.getByRole('button', { name: 'Board' }));
    expect(within(screen.getByRole('region', { name: /^To do / })).getByText('Book catering tasting')).toBeInTheDocument();
  });

  it('accepts drops between columns and ignores drops in the starting column', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);
    await user.click(screen.getByRole('button', { name: 'Board' }));
    const todo = screen.getByRole('region', { name: /^To do / });
    const target = screen.getByRole('region', { name: 'In progress 0' });
    const handle = within(todo).getByText('Book catering tasting').parentElement!.querySelector('[draggable]')!;
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (type: string, value: string) => data.set(type, value),
      getData: (type: string) => data.get(type),
      setDragImage: () => {},
    };

    fireEvent.dragStart(handle, { dataTransfer });
    fireEvent.dragOver(todo, { dataTransfer });
    fireEvent.drop(todo, { dataTransfer });
    expect(within(todo).getByText('Book catering tasting')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.dragStart(handle, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    expect(target).toHaveAttribute('data-drop-target', 'true');
    fireEvent.drop(target, { dataTransfer });
    expect(target).not.toHaveAttribute('data-drop-target');
    expect(within(target).getByText('Book catering tasting')).toBeInTheDocument();
  });

  it.each(['To do', 'In progress', 'Done'])('adds a task from the %s column', async (stage) => {
    const user = userEvent.setup();
    renderWithProviders(<><TasksPage /><ActiveTaskForm /></>);
    await user.click(screen.getByRole('button', { name: 'Board' }));
    await user.click(screen.getByRole('button', { name: `Add task to ${stage}` }));

    const form = within(screen.getByRole('dialog', { name: 'Add a task' }));
    expect(form.getByRole('combobox', { name: 'Status' })).toHaveDisplayValue(stage);
    await user.type(form.getByRole('textbox', { name: 'Task' }), 'Confirm florist delivery');
    await user.click(form.getByRole('button', { name: 'Save' }));

    const column = screen.getByRole('region', { name: new RegExp(`^${stage} `) });
    expect(within(column).getByRole('button', { name: 'View Confirm florist delivery' })).toBeInTheDocument();
  });

  it('changes status from List and keeps the active filter when switching views', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);
    const title = 'Order wedding bands';
    const filter = screen.getByRole('combobox', { name: 'Filter by status' });
    await user.selectOptions(filter, 'todo');
    const trigger = screen.getByRole('button', { name: `To do: change status for ${title}` });
    trigger.focus();
    await user.keyboard('{Enter}{Tab}{Enter}');
    expect(filter).toHaveFocus();
    expect(screen.queryByText(title)).not.toBeInTheDocument();

    await user.selectOptions(filter, 'inProgress');
    expect(screen.getByRole('button', { name: `In progress: change status for ${title}` })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Board' }));
    expect(filter).toHaveValue('inProgress');
    expect(screen.getAllByRole('region')).toHaveLength(1);
    expect(within(screen.getByRole('region', { name: 'In progress 1' })).getByText(title)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Mark task complete: ${title}` })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Move ${title} to another stage` }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    expect(filter).toHaveFocus();

    await user.selectOptions(filter, 'done');
    expect(screen.queryByRole('button', { name: `Mark task as to-do: ${title}` })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('button', { name: `Mark task as to-do: ${title}` })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers direct editing, links, attachments, and delete with Undo in both views', async () => {
    const user = userEvent.setup();
    renderWithProviders(<><TasksPage /><ActiveTaskForm /></>);
    const title = 'Order wedding bands';
    await user.click(screen.getByRole('button', { name: 'Board' }));
    await user.click(screen.getByRole('button', { name: `Edit ${title}` }));

    const dialog = screen.getByRole('dialog', { name: 'Update task' });
    const edit = within(dialog);
    await waitFor(() => expect(edit.getByRole('textbox', { name: 'Task' })).toHaveFocus());
    await user.selectOptions(edit.getByRole('combobox', { name: 'Status' }), 'inProgress');
    await user.type(edit.getByRole('textbox', { name: 'Description' }), 'Ask about engraving.');
    const file = new File(['Engraving details'], 'engraving.txt', { type: 'text/plain' });
    await user.upload(dialog.querySelector<HTMLInputElement>('input[type="file"]')!, file);
    expect(await edit.findByText('engraving.txt')).toBeInTheDocument();
    await user.click(edit.getByRole('button', { name: 'Save' }));

    const boardCard = within(screen.getByRole('region', { name: 'In progress 1' }));
    expect(boardCard.getByText('Ask about engraving.')).toBeInTheDocument();
    expect(boardCard.getByRole('link', { name: 'Open link' })).toHaveAttribute('href', 'https://www.bluenile.com/wedding-rings');
    expect(boardCard.getByRole('button', { name: 'View attachment' })).toBeInTheDocument();
    await user.click(boardCard.getByRole('button', { name: `Delete ${title}` }));
    expect(screen.queryByText(title)).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));

    await user.click(screen.getByRole('button', { name: 'List' }));
    const row = screen.getByRole('button', { name: `View ${title}` }).parentElement!;
    const listRow = within(row);
    expect(listRow.getByRole('button', { name: `Edit ${title}` })).toBeInTheDocument();
    expect(listRow.getByRole('button', { name: `In progress: change status for ${title}` })).toBeInTheDocument();
    expect(listRow.getByRole('link', { name: 'Open link' })).toHaveAttribute('href', 'https://www.bluenile.com/wedding-rings');
    expect(listRow.getByRole('button', { name: 'View attachment' })).toBeInTheDocument();
    expect(listRow.getByText('Ask about engraving.')).toBeInTheDocument();
  });

  it('creates, searches, previews, edits, and clears a multiline description', async () => {
    const user = userEvent.setup();
    renderWithProviders(<><TaskSearch /><TasksPage /><ActiveTaskForm /><PreviewModal /></>);
    const title = 'Choose reception linens';
    const description = 'Request fabric swatches.\nCompare prices on Friday.';
    await user.click(screen.getByRole('button', { name: 'Board' }));
    await user.click(screen.getByRole('button', { name: 'Add task to To do' }));

    const add = within(screen.getByRole('dialog', { name: 'Add a task' }));
    await user.type(add.getByRole('textbox', { name: 'Task' }), title);
    await user.type(add.getByRole('textbox', { name: 'Description' }), description);
    await user.click(add.getByRole('button', { name: 'Save' }));

    const search = screen.getByRole('textbox', { name: 'Search tasks' });
    await user.type(search, 'fabric swatches');
    const viewTask = () => screen.getByRole('button', { name: `View ${title}` });
    expect(viewTask()).toBeInTheDocument();
    expect(screen.getByText('Request fabric swatches. Compare prices on Friday.')).toBeInTheDocument();
    expect(planRepository.load().tasks.find((task) => task.title === title)?.description).toBe(description);

    await user.clear(search);
    await user.click(viewTask());
    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText(/Request fabric swatches\./)).toHaveTextContent(/Request fabric swatches\.\s*Compare prices on Friday\./);
    await user.click(preview.getByRole('button', { name: 'Edit' }));

    const edit = within(screen.getByRole('dialog', { name: 'Update task' }));
    await waitFor(() => expect(edit.getByRole('textbox', { name: 'Task' })).toHaveFocus());
    const editor = edit.getByRole('textbox', { name: 'Description' });
    expect(editor).toHaveValue(description);
    await user.clear(editor);
    await user.type(editor, 'Order the ivory samples.');
    await user.click(edit.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Order the ivory samples.')).toBeInTheDocument();

    await user.click(viewTask());
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Edit' }));
    const clear = within(screen.getByRole('dialog', { name: 'Update task' }));
    await waitFor(() => expect(clear.getByRole('textbox', { name: 'Task' })).toHaveFocus());
    await user.clear(clear.getByRole('textbox', { name: 'Description' }));
    await user.click(clear.getByRole('button', { name: 'Save' }));
    expect(screen.queryByText('Order the ivory samples.')).not.toBeInTheDocument();
    await user.click(viewTask());
    expect(within(screen.getByRole('dialog')).queryByText('Description')).not.toBeInTheDocument();
  });

  it('shows the actual stage in the preview and restores the stage after undoing deletion', async () => {
    const user = userEvent.setup();
    renderWithProviders(<><TasksPage /><PreviewModal /></>);
    await user.click(screen.getByRole('button', { name: 'Board' }));
    await user.click(screen.getByRole('button', { name: 'Move Order wedding bands to another stage' }));
    await user.click(screen.getByRole('button', { name: 'In progress' }));
    await user.click(screen.getByRole('button', { name: 'View Order wedding bands' }));

    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText('In progress')).toBeInTheDocument();
    expect(preview.getByRole('link', { name: 'https://www.bluenile.com/wedding-rings' })).toBeInTheDocument();
    await user.click(preview.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText('Order wedding bands')).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));
    expect(within(screen.getByRole('region', { name: 'In progress 1' })).getByText('Order wedding bands')).toBeInTheDocument();
  });

  it('shows done strikethrough in List and Board and opens preview when clicking a Board card body', async () => {
    const user = userEvent.setup();
    renderWithProviders(<><TasksPage /><ActiveTaskForm /><PreviewModal /></>);
    const title = 'Order wedding bands';

    await user.click(screen.getByRole('button', { name: `Edit ${title}` }));
    const edit = within(screen.getByRole('dialog', { name: 'Update task' }));
    await waitFor(() => expect(edit.getByRole('textbox', { name: 'Task' })).toHaveFocus());
    const descField = edit.getByRole('textbox', { name: 'Description' });
    expect(descField).toHaveAttribute('placeholder', 'Add details, checklist notes, or vendor reminders...');
    await user.type(descField, 'Confirm ring sizing.');
    await user.selectOptions(edit.getByRole('combobox', { name: 'Status' }), 'done');
    await user.click(edit.getByRole('button', { name: 'Save' }));

    expect(screen.getByText(title)).toHaveClass('line-through');

    await user.click(screen.getByRole('button', { name: 'Board' }));
    const doneColumn = screen.getByRole('region', { name: /^Done / });
    expect(within(doneColumn).getByRole('button', { name: `View ${title}` })).toHaveClass('line-through');

    await user.click(within(doneColumn).getByText('Confirm ring sizing.'));
    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText(title)).toBeInTheDocument();
    expect(preview.getByText('Confirm ring sizing.')).toBeInTheDocument();
  });

  it('hides filtered-out Board columns for Open and renders empty state when zero tasks remain', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TasksPage />);

    await user.click(screen.getByRole('button', { name: 'Board' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by status' }), 'open');
    expect(screen.getAllByRole('region')).toHaveLength(2);
    expect(screen.getByRole('region', { name: /^To do / })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /^In progress / })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Done / })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by status' }), 'all');
    for (const deleteBtn of screen.getAllByRole('button', { name: /^Delete / })) {
      await user.click(deleteBtn);
    }

    expect(screen.getByText('No tasks yet')).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('formats task descriptions with toolbar and preview tabs, strips list/board snippets, and toggles preview checklists', async () => {
    const user = userEvent.setup();
    renderWithProviders(<><TasksPage /><ActiveTaskForm /><PreviewModal /></>);
    const title = 'Finalize floral centerpiece';

    await user.click(screen.getByRole('button', { name: `Edit Order wedding bands` }));
    const edit = within(screen.getByRole('dialog', { name: 'Update task' }));
    await waitFor(() => expect(edit.getByRole('textbox', { name: 'Task' })).toHaveFocus());

    const titleInput = edit.getByRole('textbox', { name: 'Task' });
    await user.clear(titleInput);
    await user.type(titleInput, title);

    const descInput = edit.getByRole('textbox', { name: 'Description' }) as HTMLTextAreaElement;
    await user.type(descInput, 'White roses\nConfirm vase height');
    descInput.setSelectionRange(0, 'White roses'.length);
    await user.click(edit.getByRole('button', { name: /Bold/ }));
    await waitFor(() => {
      expect(descInput).toHaveValue('**White roses**\nConfirm vase height');
      expect(descInput.selectionEnd).toBe(2 + 'White roses'.length);
    });
    const line2Pos = descInput.value.length;
    descInput.setSelectionRange(line2Pos, line2Pos);
    await user.click(edit.getByRole('button', { name: /Checklist/ }));
    await waitFor(() => expect(descInput).toHaveValue('**White roses**\n- [ ] Confirm vase height'));

    await user.click(edit.getByRole('tab', { name: 'Preview' }));
    expect(edit.getByText('White roses').tagName).toBe('STRONG');
    expect(edit.getByText('Confirm vase height')).toBeInTheDocument();

    await user.click(edit.getByRole('button', { name: 'Save' }));

    // List view shows stripped plain text without markdown syntax tokens.
    expect(screen.getByText('White roses ☐ Confirm vase height')).toBeInTheDocument();

    // Board view also strips tokens and opening the card renders formatted content + interactive checklist.
    await user.click(screen.getByRole('button', { name: 'Board' }));
    expect(screen.getByText('White roses ☐ Confirm vase height')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `View ${title}` }));

    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText('White roses').tagName).toBe('STRONG');
    const checkbox = preview.getByRole('checkbox', { name: /Confirm vase height/ });
    expect(checkbox).toHaveAttribute('aria-checked', 'false');
    await user.click(checkbox);
    expect(checkbox).toHaveAttribute('aria-checked', 'true');
    expect(planRepository.load().tasks.find((t) => t.title === title)?.description).toContain('- [x] Confirm vase height');
  });

  it('keeps the status chart in view, filters by count, and remembers the expanded breakdown', async () => {
    const user = userEvent.setup();
    const today = toLocalISODate(new Date());
    const overdueDate = addDaysLocal(today, -3);
    const customTasks: Task[] = [
      { id: 'ov1', title: 'Overdue fitting', due: overdueDate, done: false, cat: 'Attire', created: 'Today' },
      { id: 'ip1', title: 'Menu tasting', due: addDaysLocal(today, 2), done: false, inProgress: true, cat: 'Catering', created: 'Today' },
      { id: 'dn1', title: 'Venue booked', due: addDaysLocal(today, -10), done: true, cat: 'Venue', created: 'Today' },
    ];

    const page = renderWithTasks(customTasks, <TasksPage />);
    expect(stat('Open')).toBe(2);

    const chart = screen.getByRole('img', { name: /Task status distribution/ });
    expect(chart.querySelectorAll('.task-tick')).toHaveLength(32);
    expect(screen.queryByRole('button', { name: 'Filter by Done (1)' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Overdue 1' }));
    const listRegion = within(page.container.querySelector('.task-list')!);
    expect(listRegion.getByText('Overdue fitting')).toBeInTheDocument();
    expect(listRegion.queryByText('Menu tasting')).not.toBeInTheDocument();
    expect(listRegion.queryByText('Venue booked')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Overdue 1' }));
    expect(listRegion.getByText('Menu tasting')).toBeInTheDocument();
    expect(listRegion.getByText('Venue booked')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open 2' }));
    expect(listRegion.queryByText('Venue booked')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Status Breakdown' }));
    await user.click(screen.getByRole('button', { name: 'Filter by Done (1)' }));
    expect(listRegion.getByText('Venue booked')).toBeInTheDocument();
    expect(listRegion.queryByText('Menu tasting')).not.toBeInTheDocument();

    page.unmount();
    renderWithTasks(customTasks, <TasksPage />);
    const breakdown = screen.getByRole('button', { name: 'Status Breakdown' });
    expect(breakdown).toHaveAttribute('aria-expanded', 'true');
    await user.click(breakdown);
    expect(screen.queryByRole('button', { name: 'Filter by Done (1)' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Task status distribution/ })).toBeInTheDocument();
  });

  it('navigates the Task Calendar, jumps to upcoming tasks, and opens preview from calendar pills', async () => {
    const user = userEvent.setup();
    const today = toLocalISODate(new Date());
    const farDue = addDaysLocal(today, 21);

    renderWithTasks(
      [
        { id: 'today-1', title: 'Confirm rehearsal', due: today, done: false, cat: 'Venue', created: 'Today' },
        { id: 'done-1', title: 'Booked rehearsal', due: today, done: true, cat: 'Venue', created: 'Today' },
        { id: 'far-1', title: 'Final headcount', due: farDue, done: false, cat: 'Guests', created: 'Today' },
      ],
      <><TasksPage /><PreviewModal /></>,
    );

    expect(screen.queryByRole('heading', { name: 'Task Calendar' })).not.toBeInTheDocument();
    expect(screen.getByText('1 task due in the next 14 days.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View calendar' }));
    expect(screen.queryByTitle('Booked rehearsal')).not.toBeInTheDocument();
    const showCompleted = screen.getByRole('checkbox', { name: 'Show completed tasks' });
    await user.click(showCompleted);
    expect(screen.getByTitle('Booked rehearsal')).toBeInTheDocument();
    await user.click(showCompleted);

    const calendarPill = screen.getByRole('button', { name: 'Confirm rehearsal', hidden: false });
    expect(calendarPill).toHaveAttribute('title', 'Confirm rehearsal');
    await user.click(calendarPill);
    expect(within(screen.getByRole('dialog')).getByText('Confirm rehearsal')).toBeInTheDocument();
    await user.keyboard('{Escape}');

    // Move ahead 1 week where no task is due -> Jump to next due button appears
    await user.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByText('No tasks due in this 7-day window.')).toBeInTheDocument();
    const jumpBtn = screen.getByRole('button', { name: /^Jump to / });
    await user.click(jumpBtn);
    expect(screen.getByTitle('Confirm rehearsal')).toBeInTheDocument();

    // Navigate 3 weeks forward to inspect far-out deadline
    await user.click(screen.getByRole('button', { name: 'Next week' }));
    await user.click(screen.getByRole('button', { name: 'Next week' }));
    await user.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByTitle('Final headcount')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide calendar' }));
    expect(screen.queryByRole('heading', { name: 'Task Calendar' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View calendar' }));
    expect(screen.getByRole('button', { name: 'Final headcount' })).toBeInTheDocument();
  });

  it('renders Timeline view cleanly (preserving undated tasks) and persists timeline choice', async () => {
    const user = userEvent.setup();
    const today = toLocalISODate(new Date());
    const timelineTasks: Task[] = [
      { id: 'ov', title: 'Past deadline', due: addDaysLocal(today, -2), done: false, cat: 'Task', created: 'Today' },
      { id: 'td', title: 'Today deadline', due: today, done: false, cat: 'Task', created: 'Today' },
      { id: 'sn', title: 'Soon deadline', due: addDaysLocal(today, 5), done: false, cat: 'Task', created: 'Today' },
      { id: 'up', title: 'Future deadline', due: addDaysLocal(today, 30), done: false, cat: 'Task', created: 'Today' },
      { id: 'ud', title: 'Flexible errand', due: '', done: false, cat: 'Task', created: 'Today' },
      { id: 'dn', title: 'Finished item', due: '', done: true, cat: 'Task', created: 'Today' },
    ];

    const page = renderWithTasks(timelineTasks, <TasksPage />);
    await user.click(screen.getByRole('button', { name: 'Timeline' }));

    expect(screen.getByRole('heading', { name: 'Overdue' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Due soon (14 days)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Upcoming' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'No due date' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Completed' })).toBeInTheDocument();
    expect(screen.getByText('Flexible errand')).toBeInTheDocument();

    page.unmount();
    renderWithTasks(timelineTasks, <TasksPage />);
    expect(screen.getByRole('button', { name: 'Timeline' })).toHaveAttribute('aria-pressed', 'true');
  });

  describe('compact workspace', () => {
    afterEach(() => vi.restoreAllMocks());

    it('collapses the overview by default and remembers the compact preference', async () => {
      measureWorkspace(240);
      const user = userEvent.setup();
      const page = renderWithProviders(<TasksPage />);

      expect(screen.queryByRole('heading', { name: 'Task Status Overview' })).not.toBeInTheDocument();
      expect(screen.queryByRole('img', { name: /Task status distribution/ })).not.toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Task view' })).toHaveValue('list');
      await user.click(screen.getByRole('button', { name: /Show overview/ }));
      expect(screen.getByRole('heading', { name: 'Task Status Overview' })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: /Task status distribution/ })).toBeInTheDocument();

      page.unmount();
      renderWithProviders(<TasksPage />);
      expect(screen.getByRole('button', { name: 'Hide overview' })).toBeInTheDocument();
    });

    it('applies category, status and sort together, keeps them across views, and restores focus', async () => {
      measureWorkspace(240);
      const user = userEvent.setup();
      renderWithProviders(<TasksPage />);

      const filters = screen.getByRole('button', { name: 'Filters' });
      await user.click(filters);
      let sheet = within(screen.getByRole('dialog', { name: 'Filters' }));
      await user.selectOptions(sheet.getByRole('combobox', { name: 'Category' }), 'Stationery');
      await user.keyboard('{Escape}');
      expect(filters).toHaveFocus();
      expect(screen.getByText('Order wedding bands')).toBeInTheDocument();

      await user.click(filters);
      sheet = within(screen.getByRole('dialog', { name: 'Filters' }));
      await user.selectOptions(sheet.getByRole('combobox', { name: 'Category' }), 'Stationery');
      await user.selectOptions(sheet.getByRole('combobox', { name: 'Status' }), 'todo');
      await user.selectOptions(sheet.getByRole('combobox', { name: 'Sort tasks' }), 'title');
      await user.click(sheet.getByRole('button', { name: 'Apply' }));
      expect(filters).toHaveAccessibleName('Filters 3');
      expect(filters).toHaveFocus();
      expect(screen.queryByText('Order wedding bands')).not.toBeInTheDocument();
      expect(screen.getByText('Send formal invitations')).toBeInTheDocument();

      await user.selectOptions(screen.getByRole('combobox', { name: 'Task view' }), 'board');
      expect(screen.getByRole('region', { name: /^To do / })).toHaveTextContent('Send formal invitations');
      await user.selectOptions(screen.getByRole('combobox', { name: 'Task view' }), 'list');
      await user.click(screen.getByRole('button', { name: 'Mark task complete: Send formal invitations' }));
      expect(filters).toHaveFocus();
      expect(screen.queryByText('Send formal invitations')).not.toBeInTheDocument();

      await user.click(filters);
      sheet = within(screen.getByRole('dialog', { name: 'Filters' }));
      await user.click(sheet.getByRole('button', { name: 'Clear filters' }));
      await user.click(sheet.getByRole('button', { name: 'Apply' }));
      expect(filters).toHaveAccessibleName('Filters');
      expect(screen.getByText('Order wedding bands')).toBeInTheDocument();
    });

    it.each(['list', 'timeline'])('keeps status and task details reachable in the compact %s view', async (view) => {
      measureWorkspace(240);
      const user = userEvent.setup();
      const title = 'Confirm photographer arrival and review the full reception shot list';
      renderWithTasks(
        [{
          id: 'photo',
          title,
          due: '',
          done: false,
          cat: 'Photography and videography coordination',
          created: 'Today',
          description: 'Ask for the arrival time.',
          url: 'https://example.com/shot-list',
        }],
        <><TasksPage /><PreviewModal /><ActiveTaskForm /></>,
      );

      await user.selectOptions(screen.getByRole('combobox', { name: 'Task view' }), view);
      expect(screen.queryByText('Ask for the arrival time.')).not.toBeInTheDocument();
      const previewTrigger = screen.getByRole('button', { name: `View ${title}` });
      const row = within(previewTrigger.parentElement!);
      await user.click(row.getByRole('button', { name: `To do: change status for ${title}` }));
      await user.click(row.getByRole('button', { name: 'In progress' }));
      await user.click(screen.getByRole('button', { name: `View ${title}` }));

      const preview = within(screen.getByRole('dialog'));
      expect(preview.getByText('In progress')).toBeInTheDocument();
      expect(preview.getByText('Ask for the arrival time.')).toBeInTheDocument();
      expect(preview.getByRole('link', { name: 'https://example.com/shot-list' })).toBeInTheDocument();
      await user.click(preview.getByRole('button', { name: 'Edit' }));
      expect(screen.getByRole('dialog', { name: 'Update task' })).toBeInTheDocument();
    });
  });

  it('sorts tasks by title and displays live checklist progress bars only on checklist tasks', async () => {
    const user = userEvent.setup();
    renderWithTasks(
      [
        {
          id: 'z-task',
          title: 'Zebra seating chart',
          due: '2026-08-01',
          done: false,
          cat: 'Guests',
          description: '- [x] Table 1\n- [ ] Table 2',
          created: 'Today',
        },
        {
          id: 'a-task',
          title: 'Arrange bouquet',
          due: '2026-09-01',
          done: false,
          cat: 'Decor',
          description: 'Pick seasonal white blooms',
          created: 'Today',
        },
      ],
      <TasksPage />,
    );

    // Only Zebra seating chart has a checklist progress bar (1/2 = 50%)
    const bars = screen.getAllByRole('progressbar');
    expect(bars).toHaveLength(1);
    expect(bars[0]).toHaveAttribute('aria-valuenow', '50');

    // Sort by Title (A–Z)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort tasks' }), 'title');
    const rowButtons = screen.getAllByRole('button', { name: /^View (Arrange bouquet|Zebra seating chart)$/ });
    expect(rowButtons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'View Arrange bouquet',
      'View Zebra seating chart',
    ]);

    // Switch to Board view and confirm card Progress label renders cleanly
    await user.click(screen.getByRole('button', { name: 'Board' }));
    expect(screen.getByText('Progress')).toBeInTheDocument();
    expect(screen.getByText('1/2 · 50%')).toBeInTheDocument();
  });

  describe('desktop workspace', () => {
    afterEach(() => vi.restoreAllMocks());

    it.each([[1100, 'complementary'], [800, 'dialog']] as const)('opens the task detail at %i px, supports checklists, and returns focus', async (width, role) => {
      measureWorkspace(width);
      const user = userEvent.setup();
      renderWithTasks(
        [
          {
            id: 'draw-1',
            title: 'Soundcheck cues',
            due: '',
            done: false,
            cat: 'Music',
            description: '- [ ] Mic 1\n- [ ] Mic 2',
            created: 'Today',
          },
        ],
        <TasksPage />,
      );

      const row = screen.getByRole('button', { name: 'View Soundcheck cues' });
      await user.click(row);
      const drawer = screen.getByRole(role, { name: 'Soundcheck cues' });
      expect(within(drawer).getByRole('heading', { name: 'Soundcheck cues' })).toBeInTheDocument();

      // Toggle checklist inside the drawer -> progress bar updates from 0% to 50%
      await user.click(within(drawer).getByRole('checkbox', { name: /Mic 1/ }));
      expect(
        screen.getByRole('progressbar', { name: '1 of 2 checklist items completed' }),
      ).toHaveAttribute('aria-valuenow', '50');

      // Escape closes drawer
      await user.keyboard('{Escape}');
      expect(screen.queryByRole(role, { name: 'Soundcheck cues' })).not.toBeInTheDocument();
      await waitFor(() => expect(row).toHaveFocus());

      // Re-open and delete -> drawer disappears automatically
      await user.click(row);
      const drawerAgain = screen.getByRole(role, { name: 'Soundcheck cues' });
      await user.click(within(drawerAgain).getByRole('button', { name: 'Delete' }));
      expect(screen.queryByRole(role, { name: 'Soundcheck cues' })).not.toBeInTheDocument();
    });

    it('keeps the move control visible in Board and opens editing from the card actions', async () => {
      measureWorkspace(1100);
      const user = userEvent.setup();
      renderWithProviders(<><TasksPage /><ActiveTaskForm /></>);
      await user.click(screen.getByRole('button', { name: 'Board' }));

      const title = 'Book catering tasting';
      const board = within(screen.getByRole('region', { name: /^To do / }));
      expect(board.getByRole('button', { name: `Move ${title} to another stage` })).toBeInTheDocument();
      await user.click(board.getByLabelText(`Actions for ${title}`));
      await user.click(board.getByRole('button', { name: `Edit ${title}` }));
      expect(screen.getByRole('dialog', { name: 'Update task' })).toBeInTheDocument();
    });
  });
});
