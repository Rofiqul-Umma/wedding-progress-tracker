import { describe, it, expect } from 'vitest';
import {
  DEFAULT_NOTE_COLOR,
  NOTE_COLORS,
  isNoteColor,
  noteSurfaceVars,
  noteTiltDeg,
} from './noteColors';

describe('noteColors', () => {
  it('recognizes all valid note colors and rejects invalid values', () => {
    for (const c of NOTE_COLORS) {
      expect(isNoteColor(c)).toBe(true);
    }
    expect(isNoteColor('')).toBe(false);
    expect(isNoteColor('neon')).toBe(false);
    expect(isNoteColor(null)).toBe(false);
    expect(isNoteColor(123)).toBe(false);
    expect(DEFAULT_NOTE_COLOR).toBe('sand');
  });

  it('returns CSS custom property references for each color', () => {
    expect(noteSurfaceVars('sage')).toEqual({
      bg: 'var(--note-sage-bg)',
      border: 'var(--note-sage-border)',
      accent: 'var(--note-sage-accent)',
    });
  });

  it('produces deterministic tilts within [-1.4, 1.4] degrees', () => {
    const sampleIds = ['n1', 'n2', 'abc-123', 'longer-note-identifier', ''];
    for (const id of sampleIds) {
      const deg = noteTiltDeg(id);
      expect(deg).toBeGreaterThanOrEqual(-1.4);
      expect(deg).toBeLessThanOrEqual(1.4);
      expect(noteTiltDeg(id)).toBe(deg);
    }
  });
});
