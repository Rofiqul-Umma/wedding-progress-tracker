import {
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
  NOTE_FONTS,
  NOTE_FONT_SIZES,
  noteFontFamilyVar,
} from '@domain/value-objects/noteTypography';
import type { TextSelectionState } from '@domain/services/noteFormat';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { IconButton } from '@presentation/components/ui/IconButton';
import { NoteFormatToolbar } from '@presentation/components/notes/NoteFormatToolbar';
import { FormattedNoteContent } from '@presentation/components/notes/FormattedNoteContent';
import { usePlan } from '@presentation/state/PlanStore';
import { useUi } from '@presentation/state/UiStore';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useFormat } from '@presentation/hooks/useFormat';
import { runNoteEditorShortcut } from '@presentation/lib/noteEditorShortcuts';
import { cn } from '@presentation/lib/cn';

/** Modal dialog for creating or editing a sticky note. */
export function NoteEditorModal() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { noteEditor, closeNoteEditor } = useUi();
  const { addNote, updateNote, deleteNote } = usePlanActions();
  const { date } = useFormat();

  const existing = noteEditor?.noteId
    ? (state.notes ?? []).find((n) => n.id === noteEditor.noteId) ?? null
    : null;

  const [title, setTitle] = useState(existing?.title ?? '');
  const [content, setContent] = useState(existing?.content ?? '');
  const [tag, setTag] = useState(existing?.tag ?? '');
  const [color, setColor] = useState<NoteColor>(existing?.color ?? DEFAULT_NOTE_COLOR);
  const [font, setFont] = useState<NoteFont>(existing?.font ?? DEFAULT_NOTE_FONT);
  const [fontSize, setFontSize] = useState<NoteFontSize>(
    existing?.fontSize ?? DEFAULT_NOTE_FONT_SIZE,
  );
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [error, setError] = useState(false);

  const headingId = useId();
  const titleId = useId();
  const contentId = useId();
  const tagId = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const vars = noteSurfaceVars(color);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!content.trim()) {
      setError(true);
      bodyRef.current?.focus();
      return;
    }
    if (existing) {
      updateNote(existing.id, {
        title: title.trim(),
        content: content.trim(),
        color,
        pinned,
        tag: tag.trim(),
        font,
        fontSize,
      });
    } else {
      addNote({
        title: title.trim(),
        content: content.trim(),
        color,
        pinned,
        tag: tag.trim(),
        font,
        fontSize,
      });
    }
    closeNoteEditor();
  }

  function applySelectionNext(next: TextSelectionState) {
    setContent(next.value);
    if (error && next.value.trim()) setError(false);
    const el = bodyRef.current;
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange?.(next.selectionStart, next.selectionEnd);
      });
    }
  }

  function onTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      bodyRef.current?.focus();
    }
  }

  function onBodyKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
      return;
    }
    runNoteEditorShortcut(e, content, applySelectionNext);
  }

  return (
    <ModalShell onClose={closeNoteEditor} labelledBy={headingId} size="md">
      <form onSubmit={onSubmit} className="flex flex-col">
        <div
          style={{ backgroundColor: vars.bg, borderColor: vars.border }}
          className="flex items-center justify-between gap-3 border-b px-4 py-4 sm:px-6"
        >
          <h2 id={headingId} className="text-lg font-bold tracking-tight text-ink">
            {existing ? t('notes.modalEditTitle') : t('notes.modalCreateTitle')}
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              aria-pressed={pinned}
              aria-label={pinned ? t('notes.composerUnpin') : t('notes.composerPin')}
              title={pinned ? t('notes.composerUnpin') : t('notes.composerPin')}
              className={cn(
                'sticky-note-action grid h-8 w-8 place-items-center rounded-lg border transition-colors',
                pinned
                  ? 'border-ink bg-ink text-on-ink'
                  : 'border-transparent text-muted hover:bg-black/5 hover:text-ink',
              )}
            >
              <Icon name="push_pin" size={16} />
            </button>
            <IconButton icon="close" label={t('common.close')} onClick={closeNoteEditor} />
          </div>
        </div>

        <div className="flex flex-col gap-4 px-4 py-5 sm:px-6">
          <div>
            <label htmlFor={titleId} className="mb-1 block text-xs font-bold text-muted">
              {t('notes.fieldTitle')}
            </label>
            <input
              id={titleId}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={onTitleKeyDown}
              placeholder={t('notes.composerPlaceholderTitle')}
              maxLength={80}
              style={{ fontFamily: noteFontFamilyVar(font) }}
              className="w-full rounded-xl border border-line-2 bg-panel px-3.5 py-2.5 text-[16px] sm:text-sm font-semibold text-ink placeholder:font-normal placeholder:text-faint focus:border-ink focus:bg-app focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor={contentId} className="text-xs font-bold text-muted">
                {t('notes.fieldContent')}
              </label>
              <div
                role="tablist"
                aria-label={`${t('notes.tabWrite')} / ${t('notes.tabPreview')}`}
                className="inline-flex rounded-lg border border-line-2 bg-panel p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'write'}
                  onClick={() => setMode('write')}
                  className={cn(
                    'rounded-md px-2.5 py-0.5 text-[11px] font-bold transition-colors',
                    mode === 'write'
                      ? 'bg-app text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {t('notes.tabWrite')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'preview'}
                  onClick={() => setMode('preview')}
                  className={cn(
                    'rounded-md px-2.5 py-0.5 text-[11px] font-bold transition-colors',
                    mode === 'preview'
                      ? 'bg-app text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {t('notes.tabPreview')}
                </button>
              </div>
            </div>

            {mode === 'write' ? (
              <div
                className={cn(
                  'overflow-hidden rounded-xl border bg-panel focus-within:border-ink focus-within:bg-app',
                  error ? 'border-bad bg-bad-soft' : 'border-line-2',
                )}
              >
                <NoteFormatToolbar
                  textareaRef={bodyRef}
                  value={content}
                  onChange={(nextValue) => {
                    setContent(nextValue);
                    if (error && nextValue.trim()) setError(false);
                  }}
                />
                <textarea
                  ref={bodyRef}
                  id={contentId}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    if (error && e.target.value.trim()) setError(false);
                  }}
                  onKeyDown={onBodyKeyDown}
                  placeholder={t('notes.composerPlaceholderBody')}
                  rows={4}
                  aria-invalid={error || undefined}
                  style={{ fontFamily: noteFontFamilyVar(font) }}
                  className="mwg-note-textarea border-0 bg-transparent px-3.5 py-2.5 text-[16px] sm:text-sm leading-relaxed text-ink placeholder:text-faint focus:outline-none"
                />
              </div>
            ) : (
              <div
                role="tabpanel"
                style={{ backgroundColor: vars.bg, borderColor: vars.border }}
                className="min-h-[124px] rounded-xl border p-3.5"
              >
                {content.trim() ? (
                  <FormattedNoteContent
                    content={content}
                    color={color}
                    font={font}
                    fontSize={fontSize}
                    variant="preview"
                  />
                ) : (
                  <p className="text-xs italic text-faint">{t('notes.previewEmpty')}</p>
                )}
              </div>
            )}

            {error && (
              <p className="mt-1 text-xs font-medium text-bad">
                {t('notes.contentRequired')}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-bold text-muted">
                {t('notes.fieldFont')}
              </span>
              <div
                role="radiogroup"
                aria-label={t('notes.fieldFont')}
                className="flex flex-wrap items-center gap-1.5"
              >
                {NOTE_FONTS.map((f) => {
                  const selected = font === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setFont(f)}
                      style={{ fontFamily: noteFontFamilyVar(f) }}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors',
                        selected
                          ? 'border-ink bg-ink text-on-ink'
                          : 'border-line-2 bg-panel text-muted hover:bg-panel-2 hover:text-ink',
                      )}
                    >
                      {t(`notes.fonts.${f}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-muted">
                {t('notes.fieldSize')}
              </span>
              <div
                role="radiogroup"
                aria-label={t('notes.fieldSize')}
                className="flex flex-wrap items-center gap-1.5"
              >
                {NOTE_FONT_SIZES.map((s) => {
                  const selected = fontSize === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setFontSize(s)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors',
                        selected
                          ? 'border-ink bg-ink text-on-ink'
                          : 'border-line-2 bg-panel text-muted hover:bg-panel-2 hover:text-ink',
                      )}
                    >
                      {t(`notes.sizes.${s}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={tagId} className="mb-1 block text-xs font-bold text-muted">
                {t('notes.fieldTag')}
              </label>
              <input
                id={tagId}
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder={t('notes.composerTagPlaceholder')}
                maxLength={24}
                className="w-full rounded-xl border border-line-2 bg-panel px-3.5 py-2 text-[16px] sm:text-sm text-ink placeholder:text-faint focus:border-ink focus:bg-app focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-muted">
                {t('notes.fieldColor')}
              </span>
              <div
                role="radiogroup"
                aria-label={t('notes.fieldColor')}
                className="flex flex-wrap items-center gap-2 pt-0.5"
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
                        'note-color-swatch grid h-7 w-7 place-items-center rounded-full border-2 transition-transform',
                        selected && 'scale-110',
                      )}
                    >
                      {selected && <Icon name="check" size={13} className="text-ink" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {existing && existing.updatedAt > 0 && (
            <p className="text-xs text-faint">
              {t('notes.updatedLabel', {
                date: date(new Date(existing.updatedAt).toISOString().slice(0, 10)),
              })}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-4 sm:px-6">
          {existing ? (
            <Button
              type="button"
              variant="dangerGhost"
              size="sm"
              icon="delete"
              onClick={() => {
                deleteNote(existing.id);
                closeNoteEditor();
              }}
            >
              {t('common.delete')}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={closeNoteEditor}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" icon="check">
              {t('notes.saveNote')}
            </Button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
