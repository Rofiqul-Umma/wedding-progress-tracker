import { useTranslation } from 'react-i18next';
import type { StickyNote } from '@domain/entities/types';
import { noteSurfaceVars } from '@domain/value-objects/noteColors';
import { noteFontFamilyVar } from '@domain/value-objects/noteTypography';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { Row } from '@presentation/components/ui/Row';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';

interface NoteListRowProps {
  note: StickyNote;
  onOpen: (id: string) => void;
  onTogglePin: (id: string) => void;
}

/**
 * Derive a scannable title and secondary snippet for mobile list rows without
 * repeating the first line of an untitled note.
 */
function formatNotePreview(
  note: StickyNote,
  untitledLabel: string,
): { primary: string; secondary: string } {
  const title = note.title.trim();
  const content = stripNoteFormatting(note.content).trim();
  if (title) {
    return { primary: title, secondary: content };
  }
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) {
    return { primary: untitledLabel, secondary: '' };
  }
  return {
    primary: lines[0],
    secondary: lines.slice(1).join(' · '),
  };
}

/** Mobile list-item presentation of a sticky note inside a `Card` + `Row` list. */
export function NoteListRow({ note, onOpen, onTogglePin }: NoteListRowProps) {
  const { t } = useTranslation();
  const vars = noteSurfaceVars(note.color);
  const noteLabel = note.title.trim() || t('notes.untitled');
  const { primary, secondary } = formatNotePreview(note, t('notes.untitled'));

  return (
    <Row
      onActivate={() => onOpen(note.id)}
      activateLabel={t('preview.viewAria', { name: noteLabel })}
    >
      <div
        aria-hidden="true"
        style={{
          backgroundColor: vars.bg,
          borderColor: vars.border,
          color: vars.accent,
        }}
        className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[11px] border"
      >
        <Icon name={note.pinned ? 'push_pin' : 'sticky_note_2'} size={18} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            style={{ fontFamily: noteFontFamilyVar(note.font) }}
            className="min-w-0 truncate text-[14.5px] font-bold text-ink"
          >
            {primary}
          </span>
          {note.tag && (
            <span
              style={{ backgroundColor: vars.bg, borderColor: vars.border, color: vars.accent }}
              className="max-w-[92px] flex-none truncate rounded-full border px-2 py-px text-[10.5px] font-bold"
            >
              {note.tag}
            </span>
          )}
        </div>
        {secondary && (
          <p className="mt-0.5 line-clamp-2 break-words text-[12.5px] leading-snug text-muted">
            {secondary}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onTogglePin(note.id)}
        aria-pressed={note.pinned}
        aria-label={
          note.pinned
            ? t('notes.unpinAria', { title: noteLabel })
            : t('notes.pinAria', { title: noteLabel })
        }
        title={
          note.pinned
            ? t('notes.unpinAria', { title: noteLabel })
            : t('notes.pinAria', { title: noteLabel })
        }
        className={cn(
          'grid h-9 w-9 flex-none place-items-center rounded-xl transition-colors',
          note.pinned
            ? 'bg-ink text-on-ink'
            : 'text-faint hover:bg-panel-2 hover:text-ink',
        )}
      >
        <Icon name="push_pin" size={16} />
      </button>
    </Row>
  );
}
