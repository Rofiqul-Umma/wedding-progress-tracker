import type { NoteFont, NoteFontSize } from '@domain/entities/types';

export const NOTE_FONTS = ['sans', 'serif', 'mono'] as const satisfies readonly NoteFont[];

export const DEFAULT_NOTE_FONT: NoteFont = 'sans';

export const NOTE_FONT_SIZES = [
  'sm',
  'md',
  'lg',
] as const satisfies readonly NoteFontSize[];

export const DEFAULT_NOTE_FONT_SIZE: NoteFontSize = 'md';

const NOTE_FONT_SET = new Set<string>(NOTE_FONTS);
const NOTE_FONT_SIZE_SET = new Set<string>(NOTE_FONT_SIZES);

/** Type guard for persisted or arbitrary sticky note font families. */
export function isNoteFont(value: unknown): value is NoteFont {
  return typeof value === 'string' && NOTE_FONT_SET.has(value);
}

/** Type guard for persisted or arbitrary sticky note body sizes. */
export function isNoteFontSize(value: unknown): value is NoteFontSize {
  return typeof value === 'string' && NOTE_FONT_SIZE_SET.has(value);
}

/** Resolve the CSS font-family custom property for a note font style. */
export function noteFontFamilyVar(font?: NoteFont): string {
  switch (font) {
    case 'serif':
      return 'var(--font-note-serif)';
    case 'mono':
      return 'var(--font-note-mono)';
    case 'sans':
    default:
      return 'var(--font-sans)';
  }
}
