import { describe, it, expect } from 'vitest';
import type { PlanState } from '@domain/entities/types';
import {
  BOARD_PADDING,
  addNote,
  bringNoteToFront,
  changeNoteColor,
  clampNotePosition,
  columnsForBoardWidth,
  deleteNote,
  effectiveNoteWidth,
  moveNote,
  nextNotePosition,
  tidyNotesBoard,
  toggleNoteChecklistItem,
  toggleNotePin,
  updateNote,
} from './notes';

function base(): PlanState {
  return {
    settings: { currency: 'USD', lang: 'en' },
    wedding: { p1: 'A', p2: 'B', date: '', venue: '', budget: 0, avatar1: '', avatar2: '' },
    vendors: [],
    budget: [],
    tasks: [],
    seserahan: [],
    shopping: [],
    contacts: [],
    guests: [],
    notes: [],
  };
}

describe('notes use cases', () => {
  it('adds a note with auto-positioned coordinates and timestamps', () => {
    const s = addNote(
      base(),
      { title: '  Flowers  ', content: '  Check white peonies  ', color: 'sage', pinned: true, tag: ' Florals ' },
      900,
      1000,
    );
    expect(s.notes).toHaveLength(1);
    expect(s.notes[0]).toMatchObject({
      title: 'Flowers',
      content: 'Check white peonies',
      color: 'sage',
      pinned: true,
      tag: 'Florals',
      x: BOARD_PADDING,
      y: BOARD_PADDING,
      zIndex: 1,
      createdAt: 1000,
      updatedAt: 1000,
    });
  });

  it('picks a non-overlapping slot for consecutive notes', () => {
    let s = addNote(base(), { content: 'First' }, 900, 100);
    s = addNote(s, { content: 'Second' }, 900, 200);
    expect(s.notes[1].x).toBeGreaterThan(s.notes[0].x);
    expect(s.notes[1].zIndex).toBe(2);
    const third = nextNotePosition(s.notes, 900);
    expect(third.x).toBeGreaterThan(s.notes[1].x);
  });

  it('clamps coordinates inside corkboard boundaries', () => {
    expect(clampNotePosition(-50, 9999, 800, 600)).toEqual({ x: BOARD_PADDING, y: 600 });
    expect(clampNotePosition(Number.NaN, 120.4)).toEqual({ x: BOARD_PADDING, y: 120 });
  });

  it('moves a note, clamps coordinates, and brings it to front', () => {
    let s = addNote(base(), { content: 'One' }, 900, 100);
    s = addNote(s, { content: 'Two' }, 900, 200);
    const firstId = s.notes[0].id;
    s = moveNote(s, firstId, 340, 210);
    expect(s.notes[0].x).toBe(340);
    expect(s.notes[0].y).toBe(210);
    expect(s.notes[0].zIndex).toBeGreaterThan(s.notes[1].zIndex);
  });

  it('brings a note to front without unnecessary churn when already on top', () => {
    let s = addNote(base(), { content: 'One' }, 900, 100);
    s = addNote(s, { content: 'Two' }, 900, 200);
    const same = bringNoteToFront(s, s.notes[1].id);
    expect(same).toBe(s);
    const raised = bringNoteToFront(s, s.notes[0].id);
    expect(raised.notes[0].zIndex).toBe(3);
  });

  it('updates content, color, and pin state', () => {
    let s = addNote(base(), { content: 'Initial' }, 900, 100);
    const id = s.notes[0].id;
    s = updateNote(s, id, { title: 'Updated', content: 'Body' }, 200);
    expect(s.notes[0]).toMatchObject({ title: 'Updated', content: 'Body', updatedAt: 200 });
    s = changeNoteColor(s, id, 'lavender', 300);
    expect(s.notes[0].color).toBe('lavender');
    s = toggleNotePin(s, id, 400);
    expect(s.notes[0].pinned).toBe(true);
    expect(s.notes[0].updatedAt).toBe(400);
  });

  it('tidies the board placing pinned notes first then most recently updated', () => {
    let s = addNote(base(), { title: 'Older unpinned', content: 'A', pinned: false, x: 500, y: 400 }, 900, 100);
    s = addNote(s, { title: 'Newer unpinned', content: 'B', pinned: false, x: 700, y: 400 }, 900, 300);
    s = addNote(s, { title: 'Pinned', content: 'C', pinned: true, x: 600, y: 500 }, 900, 200);

    const tidied = tidyNotesBoard(s, 900);
    const byTitle = new Map(tidied.notes.map((n) => [n.title, n]));
    expect(byTitle.get('Pinned')!.x).toBe(BOARD_PADDING);
    expect(byTitle.get('Pinned')!.y).toBe(BOARD_PADDING);
    expect(byTitle.get('Newer unpinned')!.x).toBeGreaterThan(BOARD_PADDING);
    expect(byTitle.get('Older unpinned')!.x).toBeGreaterThan(byTitle.get('Newer unpinned')!.x);
  });

  it('deletes a note and reports its index', () => {
    let s = addNote(base(), { content: 'Keep' }, 900, 100);
    s = addNote(s, { content: 'Remove' }, 900, 200);
    const removedRes = deleteNote(s, s.notes[1].id);
    expect(removedRes.removed?.content).toBe('Remove');
    expect(removedRes.index).toBe(1);
    expect(removedRes.state.notes).toHaveLength(1);
  });

  it('centers single-column notes and adapts card width on narrow curved screens', () => {
    expect(effectiveNoteWidth(300)).toBe(248);
    expect(effectiveNoteWidth(260)).toBe(228);
    expect(effectiveNoteWidth(210)).toBe(200);
    expect(columnsForBoardWidth(300)).toBe(1);
    expect(columnsForBoardWidth(340)).toBe(1);

    let s = addNote(base(), { title: 'Note A', content: 'A', x: 20, y: 20 }, 300, 100);
    s = addNote(s, { title: 'Note B', content: 'B', x: 288, y: 20 }, 300, 200);

    const tidied = tidyNotesBoard(s, 300);
    const cardW = effectiveNoteWidth(300);
    const expectedX = Math.round((300 - cardW) / 2);
    expect(tidied.notes.every((n) => n.x === expectedX)).toBe(true);
    expect(expectedX).toBeGreaterThanOrEqual(BOARD_PADDING);
    expect(300 - (expectedX + cardW)).toBeGreaterThanOrEqual(BOARD_PADDING);
  });

  it('persists non-default typography and omits default font/fontSize keys', () => {
    let s = addNote(base(), { content: 'Default style', font: 'sans', fontSize: 'md' }, 900, 100);
    expect('font' in s.notes[0]).toBe(false);
    expect('fontSize' in s.notes[0]).toBe(false);

    s = addNote(s, { content: 'Serif large', font: 'serif', fontSize: 'lg' }, 900, 200);
    expect(s.notes[1].font).toBe('serif');
    expect(s.notes[1].fontSize).toBe('lg');

    s = updateNote(s, s.notes[1].id, { font: 'sans', fontSize: 'md' }, 300);
    expect('font' in s.notes[1]).toBe(false);
    expect('fontSize' in s.notes[1]).toBe(false);
  });

  it('toggles checklist items inside a note and updates timestamp', () => {
    let s = addNote(base(), { content: '- [ ] Confirm cake\n- [x] Send invites' }, 900, 100);
    const id = s.notes[0].id;
    s = toggleNoteChecklistItem(s, id, 0, 250);
    expect(s.notes[0].content).toBe('- [x] Confirm cake\n- [x] Send invites');
    expect(s.notes[0].updatedAt).toBe(250);

    const unchanged = toggleNoteChecklistItem(s, id, 5, 300);
    expect(unchanged).toBe(s);
  });
});
