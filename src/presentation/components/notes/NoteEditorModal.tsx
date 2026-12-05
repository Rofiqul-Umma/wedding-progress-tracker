import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteColor } from '@domain/entities/types';
import {
  DEFAULT_NOTE_COLOR,
  NOTE_COLORS,
  noteSurfaceVars,
} from '@domain/value-objects/noteColors';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { IconButton } from '@presentation/components/ui/IconButton';
import { usePlan } from '@presentation/state/PlanStore';
import { useUi } from '@presentation/state/UiStore';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useFormat } from '@presentation/hooks/useFormat';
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
  const [pinned, setPinned] = useState(existing?.pinned ?? false);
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
      });
    } else {
      addNote({
        title: title.trim(),
        content: content.trim(),
        color,
        pinned,
        tag: tag.trim(),
      });
    }
    closeNoteEditor();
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
    }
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
              className="w-full rounded-xl border border-line-2 bg-panel px-3.5 py-2.5 text-[16px] sm:text-sm font-semibold text-ink placeholder:font-normal placeholder:text-faint focus:border-ink focus:bg-app focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={contentId} className="mb-1 block text-xs font-bold text-muted">
              {t('notes.fieldContent')}
            </label>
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
              className={cn(
                'mwg-note-textarea rounded-xl border bg-panel px-3.5 py-2.5 text-[16px] sm:text-sm leading-relaxed text-ink placeholder:text-faint focus:border-ink focus:bg-app focus:outline-none',
                error ? 'border-bad bg-bad-soft' : 'border-line-2',
              )}
            />
            {error && (
              <p className="mt-1 text-xs font-medium text-bad">
                {t('notes.contentRequired')}
              </p>
            )}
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
