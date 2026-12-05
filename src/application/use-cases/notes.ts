import type {
  NoteColor,
  NoteFont,
  NoteFontSize,
  PlanState,
  StickyNote,
} from '@domain/entities/types';
import { DEFAULT_NOTE_COLOR, isNoteColor } from '@domain/value-objects/noteColors';
import {
  DEFAULT_NOTE_FONT,
  DEFAULT_NOTE_FONT_SIZE,
  isNoteFont,
  isNoteFontSize,
} from '@domain/value-objects/noteTypography';
import { toggleNoteChecklistLine } from '@domain/services/noteFormat';
import { removeFrom } from './_collection';
import { uid } from './id';

export const NOTE_CARD_WIDTH = 248;
export const NOTE_CARD_MIN_HEIGHT = 180;
export const BOARD_PADDING = 20;
export const BOARD_GAP = 20;
export const BOARD_MAX_COORD = 2400;

export interface AddNoteInput {
  title?: string;
  content: string;
  color?: NoteColor;
  pinned?: boolean;
  tag?: string;
  font?: NoteFont;
  fontSize?: NoteFontSize;
  x?: number;
  y?: number;
}

export type UpdateNotePatch = Partial<
  Pick<StickyNote, 'title' | 'content' | 'color' | 'pinned' | 'tag' | 'font' | 'fontSize'>
>;

/** Clamp a freeform corkboard coordinate pair into safe board bounds. */
export function clampNotePosition(
  x: number,
  y: number,
  maxX: number = BOARD_MAX_COORD,
  maxY: number = BOARD_MAX_COORD,
): { x: number; y: number } {
  const safeMaxX = Math.max(BOARD_PADDING, Number.isFinite(maxX) ? maxX : BOARD_MAX_COORD);
  const safeMaxY = Math.max(BOARD_PADDING, Number.isFinite(maxY) ? maxY : BOARD_MAX_COORD);
  const rx = Number.isFinite(x) ? Math.round(x) : BOARD_PADDING;
  const ry = Number.isFinite(y) ? Math.round(y) : BOARD_PADDING;
  return {
    x: Math.max(BOARD_PADDING, Math.min(rx, safeMaxX)),
    y: Math.max(BOARD_PADDING, Math.min(ry, safeMaxY)),
  };
}

/** Return the next z-index higher than every existing note on the board. */
export function nextZIndex(notes: readonly StickyNote[]): number {
  let max = 0;
  for (const n of notes) {
    if (Number.isFinite(n.zIndex) && n.zIndex > max) max = n.zIndex;
  }
  return max + 1;
}

/** Effective sticky note card width for narrow or curved-edge mobile viewports. */
export function effectiveNoteWidth(boardWidth: number = 900): number {
  if (!Number.isFinite(boardWidth) || boardWidth <= 0) return NOTE_CARD_WIDTH;
  return Math.min(NOTE_CARD_WIDTH, Math.max(200, Math.floor(boardWidth - 32)));
}

/** Compute how many note columns comfortably fit inside a given board width. */
export function columnsForBoardWidth(boardWidth: number = 900): number {
  const safeWidth = Number.isFinite(boardWidth) && boardWidth > 0 ? boardWidth : 900;
  return Math.max(
    1,
    Math.floor((safeWidth - BOARD_PADDING * 2 + BOARD_GAP) / (NOTE_CARD_WIDTH + BOARD_GAP)),
  );
}

/** Compute the default grid slot coordinates for `index`. */
export function defaultSlotPosition(
  index: number,
  columns: number = 3,
  boardWidth?: number,
): { x: number; y: number } {
  const safeCols = Math.max(1, Math.floor(columns));
  const safeIdx = Math.max(0, Math.floor(index));
  const col = safeIdx % safeCols;
  const row = Math.floor(safeIdx / safeCols);
  let x: number;
  if (
    safeCols === 1 &&
    typeof boardWidth === 'number' &&
    Number.isFinite(boardWidth) &&
    boardWidth > 0
  ) {
    const cardW = effectiveNoteWidth(boardWidth);
    x = Math.max(BOARD_PADDING, Math.round((boardWidth - cardW) / 2));
  } else {
    x = BOARD_PADDING + col * (NOTE_CARD_WIDTH + BOARD_GAP);
  }
  return {
    x,
    y: BOARD_PADDING + row * (NOTE_CARD_MIN_HEIGHT + 36),
  };
}

/** Find the first open grid slot on the corkboard that doesn't collide with existing notes. */
export function nextNotePosition(
  notes: readonly StickyNote[],
  boardWidth: number = 900,
): { x: number; y: number } {
  const cols = columnsForBoardWidth(boardWidth);
  const list = notes ?? [];
  const limit = list.length + cols * 2 + 4;
  for (let i = 0; i < limit; i++) {
    const slot = defaultSlotPosition(i, cols, boardWidth);
    const occupied = list.some(
      (n) => Math.abs(n.x - slot.x) < 48 && Math.abs(n.y - slot.y) < 48,
    );
    if (!occupied) return slot;
  }
  const offset = (list.length % 6) * 24;
  return clampNotePosition(BOARD_PADDING + offset, BOARD_PADDING + offset);
}

/** Add a new sticky note to the corkboard. */
export function addNote(
  state: PlanState,
  input: AddNoteInput,
  boardWidth: number = 900,
  now: number = Date.now(),
): PlanState {
  const existing = state.notes ?? [];
  const coords =
    typeof input.x === 'number' &&
    Number.isFinite(input.x) &&
    typeof input.y === 'number' &&
    Number.isFinite(input.y)
      ? clampNotePosition(input.x, input.y)
      : nextNotePosition(existing, boardWidth);

  const note: StickyNote = {
    id: uid(),
    title: (input.title ?? '').trim(),
    content: input.content.trim(),
    color: isNoteColor(input.color) ? input.color : DEFAULT_NOTE_COLOR,
    pinned: input.pinned === true,
    tag: (input.tag ?? '').trim(),
    x: coords.x,
    y: coords.y,
    zIndex: nextZIndex(existing),
    createdAt: now,
    updatedAt: now,
  };
  if (isNoteFont(input.font) && input.font !== DEFAULT_NOTE_FONT) {
    note.font = input.font;
  }
  if (isNoteFontSize(input.fontSize) && input.fontSize !== DEFAULT_NOTE_FONT_SIZE) {
    note.fontSize = input.fontSize;
  }
  return { ...state, notes: [...existing, note] };
}

/** Update fields on an existing sticky note. */
export function updateNote(
  state: PlanState,
  id: string,
  patch: UpdateNotePatch,
  now: number = Date.now(),
): PlanState {
  const existing = state.notes ?? [];
  let changed = false;
  const next = existing.map((note) => {
    if (note.id !== id) return note;
    changed = true;
    const nextNote: StickyNote = {
      ...note,
      title: patch.title !== undefined ? patch.title.trim() : note.title,
      content: patch.content !== undefined ? patch.content.trim() : note.content,
      color: patch.color !== undefined && isNoteColor(patch.color) ? patch.color : note.color,
      pinned: patch.pinned !== undefined ? patch.pinned === true : note.pinned,
      tag: patch.tag !== undefined ? patch.tag.trim() : note.tag,
      updatedAt: now,
    };
    if (patch.font !== undefined) {
      if (isNoteFont(patch.font) && patch.font !== DEFAULT_NOTE_FONT) {
        nextNote.font = patch.font;
      } else {
        delete nextNote.font;
      }
    }
    if (patch.fontSize !== undefined) {
      if (isNoteFontSize(patch.fontSize) && patch.fontSize !== DEFAULT_NOTE_FONT_SIZE) {
        nextNote.fontSize = patch.fontSize;
      } else {
        delete nextNote.fontSize;
      }
    }
    return nextNote;
  });
  return changed ? { ...state, notes: next } : state;
}

/** Toggle an interactive `- [ ]` / `- [x]` checklist line inside a note. */
export function toggleNoteChecklistItem(
  state: PlanState,
  id: string,
  lineIndex: number,
  now: number = Date.now(),
): PlanState {
  const existing = state.notes ?? [];
  let changed = false;
  const next = existing.map((note) => {
    if (note.id !== id) return note;
    const updatedContent = toggleNoteChecklistLine(note.content, lineIndex);
    if (updatedContent === note.content) return note;
    changed = true;
    return {
      ...note,
      content: updatedContent,
      updatedAt: now,
    };
  });
  return changed ? { ...state, notes: next } : state;
}

/** Move a sticky note to new clamped coordinates (optionally bringing it to the front). */
export function moveNote(
  state: PlanState,
  id: string,
  x: number,
  y: number,
  bringToFront: boolean = true,
  maxX: number = BOARD_MAX_COORD,
  maxY: number = BOARD_MAX_COORD,
): PlanState {
  const existing = state.notes ?? [];
  const target = existing.find((n) => n.id === id);
  if (!target) return state;

  const clamped = clampNotePosition(x, y, maxX, maxY);
  const topZ = nextZIndex(existing);
  const needsZ = bringToFront && target.zIndex < topZ - 1;
  if (target.x === clamped.x && target.y === clamped.y && !needsZ) {
    return state;
  }

  return {
    ...state,
    notes: existing.map((n) =>
      n.id === id
        ? {
            ...n,
            x: clamped.x,
            y: clamped.y,
            zIndex: bringToFront ? topZ : n.zIndex,
          }
        : n,
    ),
  };
}

/** Raise a sticky note above all siblings on the corkboard. */
export function bringNoteToFront(state: PlanState, id: string): PlanState {
  const existing = state.notes ?? [];
  const target = existing.find((n) => n.id === id);
  if (!target) return state;
  let highest = 0;
  for (const n of existing) {
    if (n.zIndex > highest) highest = n.zIndex;
  }
  if (target.zIndex >= highest && existing.filter((n) => n.zIndex === highest).length === 1) {
    return state;
  }
  const topZ = highest + 1;
  return {
    ...state,
    notes: existing.map((n) => (n.id === id ? { ...n, zIndex: topZ } : n)),
  };
}

/** Toggle the pinned state of a sticky note and raise it to the front. */
export function toggleNotePin(
  state: PlanState,
  id: string,
  now: number = Date.now(),
): PlanState {
  const existing = state.notes ?? [];
  const target = existing.find((n) => n.id === id);
  if (!target) return state;
  const topZ = nextZIndex(existing);
  return {
    ...state,
    notes: existing.map((n) =>
      n.id === id
        ? { ...n, pinned: !n.pinned, zIndex: topZ, updatedAt: now }
        : n,
    ),
  };
}

/** Change the paper color of a sticky note. */
export function changeNoteColor(
  state: PlanState,
  id: string,
  color: NoteColor,
  now: number = Date.now(),
): PlanState {
  if (!isNoteColor(color)) return state;
  return updateNote(state, id, { color }, now);
}

/** Arrange all notes neatly into grid slots, pinned first, then by updatedAt descending. */
export function tidyNotesBoard(
  state: PlanState,
  boardWidth: number = 900,
): PlanState {
  const existing = state.notes ?? [];
  if (existing.length === 0) return state;
  const cols = columnsForBoardWidth(boardWidth);
  const ordered = [...existing].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
    return a.id.localeCompare(b.id);
  });
  const coordsById = new Map<string, { x: number; y: number; zIndex: number }>();
  ordered.forEach((note, index) => {
    const pos = defaultSlotPosition(index, cols, boardWidth);
    coordsById.set(note.id, { x: pos.x, y: pos.y, zIndex: index + 1 });
  });
  return {
    ...state,
    notes: existing.map((n) => {
      const next = coordsById.get(n.id)!;
      return { ...n, x: next.x, y: next.y, zIndex: next.zIndex };
    }),
  };
}

export interface NoteRemoval {
  state: PlanState;
  removed: StickyNote | null;
  index: number;
}

/** Remove a sticky note from the board (used with soft-delete/undo). */
export function deleteNote(state: PlanState, id: string): NoteRemoval {
  const r = removeFrom(state.notes ?? [], id);
  return {
    state: { ...state, notes: r.list },
    removed: r.removed,
    index: r.index,
  };
}
