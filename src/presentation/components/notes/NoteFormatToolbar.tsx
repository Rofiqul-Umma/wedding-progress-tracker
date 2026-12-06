import { useEffect, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteFont, NoteFontSize } from '@domain/entities/types';
import {
  DEFAULT_NOTE_FONT,
  DEFAULT_NOTE_FONT_SIZE,
  NOTE_FONTS,
  NOTE_FONT_SIZES,
} from '@domain/value-objects/noteTypography';
import {
  applyBlockFormat,
  applyInlineFormat,
  applyLinkFormat,
  type BlockFormatKind,
  type InlineFormatKind,
  type TextSelectionState,
} from '@domain/services/noteFormat';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';

interface NoteFormatToolbarProps {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (nextValue: string) => void;
  borderColor?: string;
  compact?: boolean;
  font?: NoteFont;
  onFontChange?: (font: NoteFont) => void;
  fontSize?: NoteFontSize;
  onFontSizeChange?: (size: NoteFontSize) => void;
}

const INLINE_ACTIONS: ReadonlyArray<{
  kind: InlineFormatKind;
  icon: string;
  labelKey: string;
}> = [
  { kind: 'bold', icon: 'format_bold', labelKey: 'notes.format.bold' },
  { kind: 'italic', icon: 'format_italic', labelKey: 'notes.format.italic' },
  { kind: 'underline', icon: 'format_underlined', labelKey: 'notes.format.underline' },
  { kind: 'strike', icon: 'format_strikethrough', labelKey: 'notes.format.strike' },
  { kind: 'highlight', icon: 'ink_highlighter', labelKey: 'notes.format.highlight' },
  { kind: 'code', icon: 'code', labelKey: 'notes.format.code' },
];

const BLOCK_ACTIONS: ReadonlyArray<{
  kind: BlockFormatKind;
  icon: string;
  labelKey: string;
}> = [
  { kind: 'heading', icon: 'title', labelKey: 'notes.format.heading' },
  { kind: 'bullet', icon: 'format_list_bulleted', labelKey: 'notes.format.bulletList' },
  { kind: 'numbered', icon: 'format_list_numbered', labelKey: 'notes.format.numberedList' },
  { kind: 'checklist', icon: 'fact_check', labelKey: 'notes.format.checklist' },
  { kind: 'quote', icon: 'format_quote', labelKey: 'notes.format.quote' },
];

const SIZE_SHORT: Record<NoteFontSize, string> = {
  sm: 'S',
  md: 'M',
  lg: 'L',
};

/** Formatting toolbar for the note composer and modal editor. */
export function NoteFormatToolbar({
  textareaRef,
  value,
  onChange,
  borderColor,
  compact = false,
  font = DEFAULT_NOTE_FONT,
  onFontChange,
  fontSize = DEFAULT_NOTE_FONT_SIZE,
  onFontSizeChange,
}: NoteFormatToolbarProps) {
  const { t } = useTranslation();
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function applyTransform(transform: (state: TextSelectionState) => TextSelectionState) {
    const el = textareaRef.current;
    const selectionStart = el?.selectionStart ?? value.length;
    const selectionEnd = el?.selectionEnd ?? value.length;
    const next = transform({ value, selectionStart, selectionEnd });
    onChange(next.value);
    if (el) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        el.focus();
        el.setSelectionRange?.(next.selectionStart, next.selectionEnd);
      });
    }
  }

  return (
    <div
      style={borderColor ? { borderColor } : undefined}
      className={cn(
        'flex flex-col gap-1.5',
        compact ? 'border-b pb-1.5' : 'border-b border-line-2 px-2 py-1.5',
      )}
    >
      <div
        role="toolbar"
        aria-label={t('notes.formatToolbarAria')}
        className="note-format-bar"
      >
        {INLINE_ACTIONS.map((action) => (
          <button
            key={action.kind}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyTransform((s) => applyInlineFormat(s, action.kind))}
            aria-label={t(action.labelKey)}
            title={t(action.labelKey)}
            className="note-format-btn grid h-7 w-7 flex-none place-items-center rounded-lg text-muted transition-colors hover:bg-ink/10 hover:text-ink"
          >
            <Icon name={action.icon} size={15} />
          </button>
        ))}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyTransform(applyLinkFormat)}
          aria-label={t('notes.format.link')}
          title={t('notes.format.link')}
          className="note-format-btn grid h-7 w-7 flex-none place-items-center rounded-lg text-muted transition-colors hover:bg-ink/10 hover:text-ink"
        >
          <Icon name="link" size={15} />
        </button>

        <span aria-hidden="true" className="mx-1 h-4 w-px flex-none bg-line-2" />

        {BLOCK_ACTIONS.map((action) => (
          <button
            key={action.kind}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyTransform((s) => applyBlockFormat(s, action.kind))}
            aria-label={t(action.labelKey)}
            title={t(action.labelKey)}
            className="note-format-btn grid h-7 w-7 flex-none place-items-center rounded-lg text-muted transition-colors hover:bg-ink/10 hover:text-ink"
          >
            <Icon name={action.icon} size={15} />
          </button>
        ))}
      </div>

      {compact && (onFontChange || onFontSizeChange) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {onFontChange && (
            <div
              role="radiogroup"
              aria-label={t('notes.fieldFont')}
              className="inline-flex items-center gap-1"
            >
              <Icon name="text_fields" size={13} className="mr-0.5 text-muted" />
              {NOTE_FONTS.map((f) => {
                const selected = font === f;
                return (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onFontChange(f)}
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors',
                      selected
                        ? 'border-ink bg-ink text-on-ink'
                        : 'border-transparent bg-ink/[0.06] text-muted hover:text-ink',
                    )}
                  >
                    {t(`notes.fonts.${f}`)}
                  </button>
                );
              })}
            </div>
          )}

          {onFontSizeChange && (
            <div
              role="radiogroup"
              aria-label={t('notes.fieldSize')}
              className="inline-flex items-center gap-1"
            >
              {NOTE_FONT_SIZES.map((s) => {
                const selected = fontSize === s;
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={t(`notes.sizes.${s}`)}
                    title={t(`notes.sizes.${s}`)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onFontSizeChange(s)}
                    className={cn(
                      'grid h-6 min-w-[24px] place-items-center rounded-md border px-1.5 text-[11px] font-bold transition-colors',
                      selected
                        ? 'border-ink bg-ink text-on-ink'
                        : 'border-transparent bg-ink/[0.06] text-muted hover:text-ink',
                    )}
                  >
                    {SIZE_SHORT[s]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
