import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NOTE_FONT,
  DEFAULT_NOTE_FONT_SIZE,
  NOTE_FONTS,
  NOTE_FONT_SIZES,
  isNoteFont,
  isNoteFontSize,
  noteFontFamilyVar,
} from './noteTypography';

describe('noteTypography', () => {
  it('validates allowed note font families', () => {
    for (const f of NOTE_FONTS) expect(isNoteFont(f)).toBe(true);
    expect(isNoteFont('comic')).toBe(false);
    expect(isNoteFont(null)).toBe(false);
    expect(DEFAULT_NOTE_FONT).toBe('sans');
  });

  it('validates allowed note font sizes', () => {
    for (const s of NOTE_FONT_SIZES) expect(isNoteFontSize(s)).toBe(true);
    expect(isNoteFontSize('xl')).toBe(false);
    expect(isNoteFontSize(14)).toBe(false);
    expect(DEFAULT_NOTE_FONT_SIZE).toBe('md');
  });

  it('maps each font option to its CSS custom property', () => {
    expect(noteFontFamilyVar()).toBe('var(--font-sans)');
    expect(noteFontFamilyVar('sans')).toBe('var(--font-sans)');
    expect(noteFontFamilyVar('serif')).toBe('var(--font-note-serif)');
    expect(noteFontFamilyVar('mono')).toBe('var(--font-note-mono)');
  });
});
