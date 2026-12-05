import type { NoteColor } from '@domain/entities/types';

export const NOTE_COLORS = [
  'sand',
  'butter',
  'sage',
  'blush',
  'sky',
  'lavender',
] as const satisfies readonly NoteColor[];

export const DEFAULT_NOTE_COLOR: NoteColor = 'sand';

const NOTE_COLOR_SET = new Set<string>(NOTE_COLORS);

/** Type guard for persisted or arbitrary sticky note colors. */
export function isNoteColor(value: unknown): value is NoteColor {
  return typeof value === 'string' && NOTE_COLOR_SET.has(value);
}

/** CSS custom property references for a note's theme-aware paper surface. */
export function noteSurfaceVars(color: NoteColor): {
  bg: string;
  border: string;
  accent: string;
} {
  return {
    bg: `var(--note-${color}-bg)`,
    border: `var(--note-${color}-border)`,
    accent: `var(--note-${color}-accent)`,
  };
}

/**
 * Deterministic subtle tilt between -1.4deg and +1.4deg derived from note id,
 * giving the corkboard a pinned-paper feel without render jitter.
 */
export function noteTiltDeg(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const normalized = ((Math.abs(hash) % 29) - 14) / 10;
  return Number(normalized.toFixed(1));
}
