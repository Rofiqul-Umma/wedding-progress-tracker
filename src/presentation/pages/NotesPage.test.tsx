import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Providers } from '@presentation/app/providers';
import { NoteEditorModal } from '@presentation/components/notes/NoteEditorModal';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
import { Topbar } from '@presentation/components/layout/Topbar';
import { Sidebar } from '@presentation/components/layout/Sidebar';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { seed } from '@infrastructure/persistence/seed';
import { STORE_KEY } from '@infrastructure/persistence/storeKey';
import { renderWithProviders } from '../../test/renderWithProviders';
import { NotesPage } from './NotesPage';

function NotesWithChrome() {
  const { noteEditor } = useUi();
  const { setState } = usePlan();
  const { go } = useNav();
  return (
    <>
      <button type="button" onClick={() => go('notes')}>
        go-notes
      </button>
      <button
        type="button"
        onClick={() =>
          setState((s) => ({ ...s, settings: { ...s.settings, lang: 'id' } }))
        }
      >
        switch-id
      </button>
      <Sidebar />
      <Topbar />
      <NotesPage />
      <PreviewModal />
      {noteEditor && <NoteEditorModal />}
    </>
  );
}

describe('NotesPage (corkboard)', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      value: originalMatchMedia,
      configurable: true,
      writable: true,
    });
  });

  it('renders seeded sticky notes on the corkboard canvas', () => {
    renderWithProviders(<NotesWithChrome />);
    expect(screen.getByTestId('corkboard-viewport')).toBeInTheDocument();
    expect(screen.getByText('Ceremony vibe ideas')).toBeInTheDocument();
    expect(screen.getByText('Questions for caterer')).toBeInTheDocument();
    expect(screen.getByText('First dance shortlist')).toBeInTheDocument();
  });

  it('renders empty state when there are no notes and opens editor modal on click', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...seed(), notes: [] }));
    render(
      <Providers>
        <NotesWithChrome />
      </Providers>,
    );

    expect(screen.getByText('Your corkboard is empty')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add note' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('New sticky note')).toBeInTheDocument();
  });

  it('creates a sticky note via quick composer and guards IME Enter in title', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...seed(), notes: [] }));
    render(
      <Providers>
        <NotesWithChrome />
      </Providers>,
    );

    const collapsedInput = screen.getByPlaceholderText('Take a note for your wedding board…');
    await user.click(collapsedInput);

    const titleInput = screen.getByPlaceholderText('Title (optional)');
    const bodyInput = screen.getByPlaceholderText('Take a note for your wedding board…');

    await user.type(titleInput, 'Seating');
    // IME composition Enter should NOT jump focus away from title.
    fireEvent.keyDown(titleInput, { key: 'Enter', isComposing: true, keyCode: 229 });
    expect(titleInput).toHaveFocus();

    await user.type(bodyInput, 'Keep kids near parents');
    await user.click(screen.getByRole('radio', { name: 'Sage' }));
    await user.click(screen.getByRole('button', { name: 'Pin to board' }));

    await waitFor(() => {
      expect(screen.getByText('Seating')).toBeInTheDocument();
      expect(screen.getByText('Keep kids near parents')).toBeInTheDocument();
    });
  });

  it('moves a note with keyboard arrow keys on the drag handle and announces direction', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotesWithChrome />);

    const card = screen.getAllByTestId(/^sticky-note-/)[0];
    const initialLeft = parseInt(card.style.left, 10);
    const initialTop = parseInt(card.style.top, 10);

    const handle = within(card).getByRole('button', {
      name: /focus and use arrow keys to reposition/i,
    });
    handle.focus();

    await user.keyboard('{ArrowRight}{ArrowDown}');

    expect(parseInt(card.style.left, 10)).toBeGreaterThan(initialLeft);
    expect(parseInt(card.style.top, 10)).toBeGreaterThan(initialTop);

    await waitFor(() => {
      const liveRegion = document.querySelector('[aria-live="polite"]');
      expect(liveRegion?.textContent).toMatch(/moved down/i);
      expect(liveRegion?.textContent).not.toMatch(/\d+px/);
    });
  });

  it('supports single-pointer move controls and Tidy board', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotesWithChrome />);

    const cards = screen.getAllByTestId(/^sticky-note-/);
    const firstCard = cards[0];
    const startLeft = parseInt(firstCard.style.left, 10);

    await user.click(within(firstCard).getByRole('button', { name: /^Reposition /i }));
    await user.click(within(firstCard).getByRole('button', { name: 'Move right' }));

    expect(parseInt(firstCard.style.left, 10)).toBe(startLeft + 80);

    await user.click(screen.getByRole('button', { name: 'Tidy board' }));
    // Both pinned notes snap to the top grid slots (20px and 288px, newest updated first).
    const sortedLefts = cards.map((c) => parseInt(c.style.left, 10)).slice(0, 2).sort((a, b) => a - b);
    expect(sortedLefts).toEqual([20, 288]);
  });

  it('filters by pinned/color/search, edits via modal, and soft-deletes with Undo', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotesWithChrome />);

    await user.click(screen.getByRole('button', { name: 'go-notes' }));

    // Filter to Pinned
    await user.click(screen.getByRole('button', { name: /Pinned \(2\)/i }));
    expect(screen.getByText('Ceremony vibe ideas')).toBeInTheDocument();
    expect(screen.queryByText('First dance shortlist')).not.toBeInTheDocument();

    // Reset filter to All notes
    await user.click(screen.getByRole('button', { name: 'All notes' }));
    expect(screen.getByText('First dance shortlist')).toBeInTheDocument();

    // Edit a note
    await user.click(
      screen.getByRole('button', { name: 'Edit Ceremony vibe ideas' }),
    );
    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).not.toBe(dialog);
    });
    const titleField = within(dialog).getByLabelText('Title');
    await user.clear(titleField);
    await user.type(titleField, 'Outdoor ceremony vision');
    await user.click(within(dialog).getByRole('button', { name: 'Save note' }));

    await waitFor(() => {
      expect(screen.getByText('Outdoor ceremony vision')).toBeInTheDocument();
    });

    // Search via Topbar
    const searchbox = screen.getByRole('searchbox', { name: /search/i });
    await user.type(searchbox, 'Outdoor');
    expect(screen.getByText('Outdoor ceremony vision')).toBeInTheDocument();
    expect(screen.queryByText('First dance shortlist')).not.toBeInTheDocument();
    await user.clear(searchbox);

    // Delete + Undo
    await user.click(
      screen.getByRole('button', { name: 'Delete Outdoor ceremony vision' }),
    );
    await waitFor(() => {
      expect(screen.queryByText('Outdoor ceremony vision')).not.toBeInTheDocument();
    });
    const undoBtn = screen.getByRole('button', { name: 'Undo' });
    await user.click(undoBtn);
    await waitFor(() => {
      expect(screen.getByText('Outdoor ceremony vision')).toBeInTheDocument();
    });
  });

  it('switches labels to Indonesian cleanly', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotesWithChrome />);

    await user.click(screen.getByRole('button', { name: 'go-notes' }));
    await user.click(screen.getByRole('button', { name: 'switch-id' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Catatan');
      expect(screen.getByRole('button', { name: 'Rapikan papan' })).toBeInTheDocument();
    });
  });

  it('uses mobile-friendly non-zooming inputs and responsive corkboard classes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotesWithChrome />);

    const collapsedInput = screen.getByPlaceholderText('Take a note for your wedding board…');
    expect(collapsedInput.className).toContain('text-[16px]');
    await user.click(collapsedInput);

    // Expanding moves focus straight to the multiline textarea for single-tap mobile typing.
    const bodyTextarea = screen.getByPlaceholderText('Take a note for your wedding board…');
    expect(bodyTextarea.tagName).toBe('TEXTAREA');
    expect(bodyTextarea).toHaveFocus();

    const titleInput = screen.getByPlaceholderText('Title (optional)');
    const tagInput = screen.getByPlaceholderText('Tag (e.g. Vows, Venue)');
    expect(titleInput.className).toContain('text-[16px]');
    expect(tagInput.className).toContain('note-composer-tag');
    expect(tagInput.className).toContain('text-[16px]');

    const toolbar = document.querySelector('.notes-toolbar');
    const chips = document.querySelector('.notes-filter-chips');
    expect(toolbar).toBeInTheDocument();
    expect(chips).toBeInTheDocument();
  });

  it('renders regular grouped list items on mobile (<= 640px) with tap-to-edit and filters', async () => {
    Object.defineProperty(window, 'matchMedia', {
      value: (query: string) => ({
        matches: query.includes('max-width: 640px'),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
      configurable: true,
      writable: true,
    });

    const user = userEvent.setup();
    renderWithProviders(<NotesWithChrome />);

    // Corkboard canvas is replaced by regular Card + Row list items.
    expect(screen.queryByTestId('corkboard-viewport')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Pinned/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Others/i })).toBeInTheDocument();
    expect(screen.getByText('Ceremony vibe ideas')).toBeInTheDocument();
    expect(screen.getByText('First dance shortlist')).toBeInTheDocument();

    // Tapping a row's pin button toggles pin without opening the modal.
    const pinFirstDance = screen.getByRole('button', {
      name: 'Pin First dance shortlist',
    });
    await user.click(pinFirstDance);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Unpin First dance shortlist' }),
    ).toHaveAttribute('aria-pressed', 'true');

    // Filtering via SegmentedFilter ("Pinned") and Color <Select>.
    await user.click(screen.getByRole('button', { name: /^Pinned\b/i }));
    expect(screen.getByText('First dance shortlist')).toBeInTheDocument();
    expect(screen.queryByText('Day-of emergency kit')).not.toBeInTheDocument();

    const colorSelect = screen.getByRole('combobox', {
      name: 'Filter notes by color',
    });
    await user.selectOptions(colorSelect, 'butter');
    expect(screen.getByText('First dance shortlist')).toBeInTheDocument();
    expect(screen.queryByText('Ceremony vibe ideas')).not.toBeInTheDocument();

    // Tapping the note row opens the read-only preview modal first (not the edit form).
    await user.click(
      screen.getByRole('button', { name: 'View First dance shortlist' }),
    );
    const previewDialog = screen.getByRole('dialog');
    expect(
      within(previewDialog).getByRole('heading', { name: 'First dance shortlist' }),
    ).toBeInTheDocument();
    expect(within(previewDialog).getByText(/La Vie En Rose/i)).toBeInTheDocument();
    expect(screen.queryByText('Edit sticky note')).not.toBeInTheDocument();

    // Clicking Edit inside the preview modal opens the note editor.
    await user.click(within(previewDialog).getByRole('button', { name: 'Edit' }));
    await waitFor(() => {
      expect(screen.getByText('Edit sticky note')).toBeInTheDocument();
    });
  });

  it('supports formatting toolbar, keyboard shortcuts, typography presets, and live preview in NoteEditorModal', async () => {
    const user = userEvent.setup();
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...seed(), notes: [] }));
    render(
      <Providers>
        <NotesWithChrome />
      </Providers>,
    );

    await user.click(screen.getByRole('button', { name: 'Add note' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(dialog.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).not.toBe(dialog);
    });

    const titleField = within(dialog).getByLabelText('Title');
    await user.type(titleField, 'Wedding vows');

    const bodyField = within(dialog).getByLabelText('Note') as HTMLTextAreaElement;
    await user.type(bodyField, 'Always choose love');
    bodyField.setSelectionRange(7, 13);

    // Toolbar button wraps selection with highlight (`==choose==`).
    await user.click(within(dialog).getByRole('button', { name: /Highlight/i }));
    expect(bodyField.value).toBe('Always ==choose== love');
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

    // Keyboard shortcut (`Ctrl+B`) wraps selection cleanly too.
    bodyField.setSelectionRange(18, 22);
    fireEvent.keyDown(bodyField, { key: 'b', ctrlKey: true });
    expect(bodyField.value).toBe('Always ==choose== **love**');
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

    // Append a line, toggle it into a checklist via toolbar button, and verify Enter continuation.
    bodyField.setSelectionRange(bodyField.value.length, bodyField.value.length);
    await user.type(bodyField, '\nBring vows card');
    await user.click(within(dialog).getByRole('button', { name: 'Checklist' }));
    expect(bodyField.value).toContain('- [ ] Bring vows card');
    bodyField.setSelectionRange(bodyField.value.length, bodyField.value.length);
    fireEvent.keyDown(bodyField, { key: 'Enter' });
    expect(bodyField.value.endsWith('\n- [ ] ')).toBe(true);
    await user.type(bodyField, 'Practice once more');

    // Choose Serif font & Large size.
    await user.click(within(dialog).getByRole('radio', { name: 'Serif' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Large' }));

    // Switch to live Preview tab inside editor modal.
    await user.click(within(dialog).getByRole('tab', { name: 'Preview' }));
    const markEl = dialog.querySelector('mark.note-rich-mark');
    const strongEl = dialog.querySelector('strong');
    expect(markEl).toHaveTextContent('choose');
    expect(strongEl).toHaveTextContent('love');
    expect(within(dialog).getByText('Bring vows card')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Save note' }));

    // Saved card reflects formatted elements, Serif font, and interactive checklist.
    const card = await waitFor(() => screen.getByTestId(/^sticky-note-/));
    expect(card.querySelector('mark.note-rich-mark')).toHaveTextContent('choose');
    expect(card.querySelector('strong')).toHaveTextContent('love');
    expect(within(card).getByRole('heading', { name: 'Wedding vows' }).style.fontFamily).toContain(
      '--font-note-serif',
    );

    const checkbox = within(card).getByRole('checkbox', {
      name: /Toggle checklist item: Bring vows card/i,
    });
    expect(checkbox).toHaveAttribute('aria-checked', 'false');
    await user.click(checkbox);
    // Toggling checklist inside the card updates state without opening PreviewModal.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      within(card).getByRole('checkbox', {
        name: /Toggle checklist item: Bring vows card/i,
      }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('strips raw markdown delimiters on mobile NoteListRow and toggles checklist inside PreviewModal', async () => {
    Object.defineProperty(window, 'matchMedia', {
      value: (query: string) => ({
        matches: query.includes('max-width: 640px'),
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
      configurable: true,
      writable: true,
    });

    const formattedSeed = seed();
    formattedSeed.notes = [
      {
        id: 'fmt-1',
        title: 'Day-of script',
        content: '## **Cue sheet**\n- [ ] Test ==mic== audio',
        color: 'butter',
        pinned: true,
        tag: 'MC',
        font: 'serif',
        fontSize: 'lg',
        x: 20,
        y: 20,
        zIndex: 1,
        createdAt: 1000,
        updatedAt: 2000,
      },
    ];
    localStorage.setItem(STORE_KEY, JSON.stringify(formattedSeed));

    const user = userEvent.setup();
    render(
      <Providers>
        <NotesWithChrome />
      </Providers>,
    );

    // Raw markdown delimiters are stripped on mobile list snippets.
    expect(screen.queryByText(/\*\*Cue sheet\*\*/)).not.toBeInTheDocument();
    expect(screen.getByText(/Cue sheet/)).toBeInTheDocument();
    expect(screen.getByText(/☐ Test mic audio/)).toBeInTheDocument();

    // Tap row -> opens PreviewModal with rich styling and interactive checklist.
    await user.click(screen.getByRole('button', { name: 'View Day-of script' }));
    const previewDialog = screen.getByRole('dialog');
    expect(previewDialog.querySelector('mark.note-rich-mark')).toHaveTextContent('mic');
    const previewCheck = within(previewDialog).getByRole('checkbox', {
      name: /Toggle checklist item: Test mic audio/i,
    });
    expect(previewCheck).toHaveAttribute('aria-checked', 'false');
    await user.click(previewCheck);
    expect(
      within(previewDialog).getByRole('checkbox', {
        name: /Toggle checklist item: Test mic audio/i,
      }),
    ).toHaveAttribute('aria-checked', 'true');
  });
});
