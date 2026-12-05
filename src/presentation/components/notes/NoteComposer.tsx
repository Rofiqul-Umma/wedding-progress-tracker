import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteColor, NoteFont, NoteFontSize } from '@domain/entities/types';
import {
  DEFAULT_NOTE_COLOR,
  NOTE_COLORS,
  noteSurfaceVars,
} from '@domain/value-objects/noteColors';
import {
  DEFAULT_NOTE_FONT,
  DEFAULT_NOTE_FONT_SIZE,
  noteFontFamilyVar,
} from '@domain/value-objects/noteTypography';
import type { TextSelectionState } from '@domain/services/noteFormat';
import { Icon } from '@presentation/components/ui/Icon';
import { Button } from '@presentation/components/ui/Button';
import { NoteFormatToolbar } from '@presentation/components/notes/NoteFormatToolbar';
import { runNoteEditorShortcut } from '@presentation/lib/noteEditorShortcuts';
import { cn } from '@presentation/lib/cn';

interface NoteComposerProps {
  onCreate: (input: {
    title: string;
    content: string;
    color: NoteColor;
    pinned: boolean;
    tag: string;
    font: NoteFont;
    fontSize: NoteFontSize;
  }) => void;
}

/** Expandable quick-compose bar at the top of the corkboard. */
export function NoteComposer({ onCreate }: NoteComposerProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState('');
  const [color, setColor] = useState<NoteColor>(DEFAULT_NOTE_COLOR);
  const [font, setFont] = useState<NoteFont>(DEFAULT_NOTE_FONT);
  const [fontSize, setFontSize] = useState<NoteFontSize>(DEFAULT_NOTE_FONT_SIZE);
  const [pinned, setPinned] = useState(false);

  const titleId = useId();
  const bodyId = useId();
  const tagId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const shouldFocusBodyRef = useRef(false);

  useEffect(() => {
    if (!expanded || !shouldFocusBodyRef.current) return;
    shouldFocusBodyRef.current = false;
    const el = bodyRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange?.(len, len);
  }, [expanded]);

  const vars = noteSurfaceVars(color);

  function reset() {
    setTitle('');
    setContent('');
    setTag('');
    setColor(DEFAULT_NOTE_COLOR);
    setFont(DEFAULT_NOTE_FONT);
    setFontSize(DEFAULT_NOTE_FONT_SIZE);
    setPinned(false);
    setExpanded(false);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!content.trim()) {
      setExpanded(true);
      bodyRef.current?.focus();
      return;
    }
    onCreate({
      title: title.trim(),
      content: content.trim(),
      color,
      pinned,
      tag: tag.trim(),
      font,
      fontSize,
    });
    reset();
  }

  function applySelectionNext(next: TextSelectionState) {
    setContent(next.value);
    const el = bodyRef.current;
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange?.(next.selectionStart, next.selectionEnd);
      });
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      bodyRef.current?.focus();
    } else if (e.key === 'Escape' && !title && !content && !tag) {
      setExpanded(false);
    }
  }

  function handleBodyKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
      return;
    }
    if (e.key === 'Escape' && !title && !content && !tag) {
      setExpanded(false);
      return;
    }
    runNoteEditorShortcut(e, content, applySelectionNext);
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{ backgroundColor: vars.bg, borderColor: vars.border }}
      className="note-composer rounded-2xl border p-3 shadow-sm transition-colors duration-150"
    >
      {!expanded ? (
        <div className="flex items-center gap-2">
          <Icon name="sticky_note_2" size={18} className="flex-none text-muted" />
          <label htmlFor={bodyId} className="visually-hidden">
            {t('notes.fieldContent')}
          </label>
          <input
            id={bodyId}
            type="text"
            value={content}
            onFocus={() => {
              shouldFocusBodyRef.current = true;
              setExpanded(true);
            }}
            onClick={() => {
              shouldFocusBodyRef.current = true;
              setExpanded(true);
            }}
            onChange={(e) => {
              shouldFocusBodyRef.current = true;
              setContent(e.target.value);
              setExpanded(true);
            }}
            placeholder={t('notes.composerPlaceholderBody')}
            className="min-w-0 flex-1 border-0 bg-transparent text-[16px] sm:text-sm text-ink placeholder:text-faint focus:outline-none"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon="add"
            aria-label={t('common.add')}
            onClick={() => {
              shouldFocusBodyRef.current = true;
              setExpanded(true);
            }}
            className="flex-none"
          >
            <span className="max-[360px]:hidden">{t('common.add')}</span>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor={titleId} className="visually-hidden">
              {t('notes.fieldTitle')}
            </label>
            <input
              id={titleId}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={handleTitleKeyDown}
              placeholder={t('notes.composerPlaceholderTitle')}
              maxLength={80}
              style={{ fontFamily: noteFontFamilyVar(font) }}
              className="min-w-0 flex-1 border-0 bg-transparent text-[16px] sm:text-sm font-bold text-ink placeholder:font-medium placeholder:text-faint focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              aria-pressed={pinned}
              aria-label={pinned ? t('notes.composerUnpin') : t('notes.composerPin')}
              title={pinned ? t('notes.composerUnpin') : t('notes.composerPin')}
              className={cn(
                'sticky-note-action grid h-8 w-8 flex-none place-items-center rounded-lg border transition-colors',
                pinned
                  ? 'border-ink bg-ink text-on-ink'
                  : 'border-transparent text-muted hover:bg-ink/10 hover:text-ink',
              )}
            >
              <Icon name={pinned ? 'push_pin' : 'push_pin'} size={16} />
            </button>
          </div>

          <NoteFormatToolbar
            textareaRef={bodyRef}
            value={content}
            onChange={setContent}
            borderColor={vars.border}
            compact
            font={font}
            onFontChange={setFont}
            fontSize={fontSize}
            onFontSizeChange={setFontSize}
          />

          <div>
            <label htmlFor={bodyId} className="visually-hidden">
              {t('notes.fieldContent')}
            </label>
            <textarea
              ref={bodyRef}
              id={bodyId}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={handleBodyKeyDown}
              placeholder={t('notes.composerPlaceholderBody')}
              rows={3}
              style={{ fontFamily: noteFontFamilyVar(font) }}
              className="mwg-note-textarea border-0 bg-transparent text-[16px] sm:text-sm leading-relaxed text-ink placeholder:text-faint focus:outline-none"
            />
          </div>

          <div
            style={{ borderColor: vars.border }}
            className="note-composer-footer border-t pt-2"
          >
            <div className="note-composer-meta">
              <div
                role="radiogroup"
                aria-label={t('notes.fieldColor')}
                className="flex flex-wrap items-center gap-1.5"
              >
                {NOTE_COLORS.map((c) => {
                  const swatch = noteSurfaceVars(c);
                  const selected = color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={t(`notes.colors.${c}`)}
                      title={t(`notes.colors.${c}`)}
                      onClick={() => setColor(c)}
                      style={{
                        backgroundColor: swatch.bg,
                        borderColor: selected ? 'var(--color-ink)' : swatch.border,
                      }}
                      className={cn(
                        'note-color-swatch grid h-6 w-6 place-items-center rounded-full border-2 transition-transform',
                        selected && 'scale-110',
                      )}
                    >
                      {selected && <Icon name="check" size={12} className="text-ink" />}
                    </button>
                  );
                })}
              </div>

              <label htmlFor={tagId} className="visually-hidden">
                {t('notes.fieldTag')}
              </label>
              <input
                id={tagId}
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder={t('notes.composerTagPlaceholder')}
                maxLength={24}
                style={{ borderColor: vars.border }}
                className="note-composer-tag rounded-lg border bg-app/50 px-2.5 py-1 text-[16px] sm:text-xs font-medium text-ink placeholder:text-faint focus:border-ink focus:outline-none"
              />
            </div>

            <div className="note-composer-actions">
              <Button type="button" variant="ghost" size="sm" onClick={reset}>
                {t('notes.composerCancel')}
              </Button>
              <Button type="submit" variant="primary" size="sm" icon="push_pin">
                {t('notes.composerAdd')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
