import type { KeyboardEvent } from 'react';
import {
  applyInlineFormat,
  applyLinkFormat,
  handleNoteEnterKey,
  type TextSelectionState,
} from '@domain/services/noteFormat';

/**
 * Handle formatting keyboard shortcuts (`Cmd/Ctrl+B/I/U/K`, `Cmd/Ctrl+Shift+X/H`)
 * and smart list continuation on `Enter` inside a note `<textarea>`.
 */
export function runNoteEditorShortcut(
  e: KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  applyNext: (next: TextSelectionState) => void,
): boolean {
  if (e.nativeEvent.isComposing || e.keyCode === 229) return false;

  const target = e.currentTarget;
  const selectionStart = target.selectionStart ?? value.length;
  const selectionEnd = target.selectionEnd ?? value.length;
  const current: TextSelectionState = { value, selectionStart, selectionEnd };

  const mod = (e.metaKey || e.ctrlKey) && !e.altKey;
  if (mod) {
    const key = e.key.toLowerCase();
    let next: TextSelectionState | null = null;
    if (!e.shiftKey && key === 'b') next = applyInlineFormat(current, 'bold');
    else if (!e.shiftKey && key === 'i') next = applyInlineFormat(current, 'italic');
    else if (!e.shiftKey && key === 'u') next = applyInlineFormat(current, 'underline');
    else if (!e.shiftKey && key === 'k') next = applyLinkFormat(current);
    else if (e.shiftKey && key === 'x') next = applyInlineFormat(current, 'strike');
    else if (e.shiftKey && key === 'h') next = applyInlineFormat(current, 'highlight');

    if (next) {
      e.preventDefault();
      applyNext(next);
      return true;
    }
  }

  if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    const next = handleNoteEnterKey(current);
    if (next) {
      e.preventDefault();
      applyNext(next);
      return true;
    }
  }

  return false;
}
