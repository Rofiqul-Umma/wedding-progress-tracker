import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteColor, StickyNote } from '@domain/entities/types';
import {
  NOTE_COLORS,
  noteSurfaceVars,
  noteTiltDeg,
} from '@domain/value-objects/noteColors';
import { noteFontFamilyVar } from '@domain/value-objects/noteTypography';
import { clampNotePosition } from '@application/use-cases/notes';
import { Icon } from '@presentation/components/ui/Icon';
import { FormattedNoteContent } from '@presentation/components/notes/FormattedNoteContent';
import { useMotionAllowed } from '@presentation/hooks/useMotionAllowed';
import { cn } from '@presentation/lib/cn';

const KEYBOARD_STEP = 24;
const KEYBOARD_LARGE_STEP = 80;
const DRAG_THRESHOLD_PX = 4;

function supportsNativePopover(): boolean {
  return typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
}

interface StickyNoteCardProps {
  note: StickyNote;
  maxX: number;
  maxY: number;
  onMove: (id: string, x: number, y: number) => void;
  onBringToFront: (id: string) => void;
  onTogglePin: (id: string) => void;
  onToggleChecklist?: (id: string, lineIndex: number) => void;
  onChangeColor: (id: string, color: NoteColor) => void;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAnnounce: (message: string) => void;
}

export function StickyNoteCard({
  note,
  maxX,
  maxY,
  onMove,
  onBringToFront,
  onTogglePin,
  onToggleChecklist,
  onChangeColor,
  onOpen,
  onEdit,
  onDelete,
  onAnnounce,
}: StickyNoteCardProps) {
  const { t } = useTranslation();
  const motionAllowed = useMotionAllowed();
  const colorPopoverId = useId();
  const movePopoverId = useId();
  const colorPopoverRef = useRef<HTMLDivElement>(null);
  const movePopoverRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);

  const [fallbackOpenMenu, setFallbackOpenMenu] = useState<'color' | 'move' | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dragDelta, setDragDelta] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    active: boolean;
    cancelled: boolean;
    dx: number;
    dy: number;
  } | null>(null);

  const nativePopover = supportsNativePopover();
  const noteLabel = note.title.trim() || t('notes.untitled');
  const vars = noteSurfaceVars(note.color);
  const tilt = motionAllowed ? noteTiltDeg(note.id) : 0;

  useEffect(() => {
    if (dragging) {
      document.documentElement.classList.add('corkboard-dragging');
      return () => {
        document.documentElement.classList.remove('corkboard-dragging');
      };
    }
    return undefined;
  }, [dragging]);

  // Close fallback popovers on outside click / Escape when native Popover API is unavailable (e.g. jsdom).
  useEffect(() => {
    if (nativePopover || !fallbackOpenMenu) return;
    function onDocKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') setFallbackOpenMenu(null);
    }
    document.addEventListener('keydown', onDocKey);
    return () => document.removeEventListener('keydown', onDocKey);
  }, [fallbackOpenMenu, nativePopover]);

  function finishDrag(commit: boolean) {
    const session = dragSessionRef.current;
    dragSessionRef.current = null;
    setDragging(false);
    setDragDelta({ dx: 0, dy: 0 });
    if (commit && session && session.active && !session.cancelled) {
      const clamped = clampNotePosition(
        session.originX + session.dx,
        session.originY + session.dy,
        maxX,
        maxY,
      );
      onMove(note.id, clamped.x, clamped.y);
    }
  }

  function onHandlePointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    if (dragSessionRef.current) return;
    onBringToFront(note.id);
    dragSessionRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: note.x,
      originY: note.y,
      active: false,
      cancelled: false,
      dx: 0,
      dy: 0,
    };
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Safe in jsdom or synthetic pointer events.
      }
    }
  }

  function onHandlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId || session.cancelled) return;
    const rawDx = e.clientX - session.startClientX;
    const rawDy = e.clientY - session.startClientY;
    if (!session.active && Math.hypot(rawDx, rawDy) < DRAG_THRESHOLD_PX) return;

    session.active = true;
    const clamped = clampNotePosition(
      session.originX + rawDx,
      session.originY + rawDy,
      maxX,
      maxY,
    );
    const dx = clamped.x - session.originX;
    const dy = clamped.y - session.originY;
    session.dx = dx;
    session.dy = dy;
    setDragging(true);
    setDragDelta({ dx, dy });
  }

  function onHandlePointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    if (typeof e.currentTarget.releasePointerCapture === 'function') {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore synthetic events.
      }
    }
    finishDrag(true);
  }

  function onHandlePointerCancel(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    session.cancelled = true;
    finishDrag(false);
  }

  function onHandleLostCapture() {
    if (dragSessionRef.current) {
      finishDrag(!dragSessionRef.current.cancelled);
    }
  }

  function stepMove(dx: number, dy: number, announcementKey: string) {
    const next = clampNotePosition(note.x + dx, note.y + dy, maxX, maxY);
    if (next.x === note.x && next.y === note.y) return;
    onMove(note.id, next.x, next.y);
    onAnnounce(t(announcementKey, { title: noteLabel }));
  }

  function onHandleKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Escape' && dragSessionRef.current) {
      e.preventDefault();
      e.stopPropagation();
      dragSessionRef.current.cancelled = true;
      finishDrag(false);
      onAnnounce(t('notes.dragCancelled', { title: noteLabel }));
      return;
    }

    const step = e.shiftKey ? KEYBOARD_LARGE_STEP : KEYBOARD_STEP;
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        stepMove(0, -step, 'notes.movedUp');
        break;
      case 'ArrowDown':
        e.preventDefault();
        stepMove(0, step, 'notes.movedDown');
        break;
      case 'ArrowLeft':
        e.preventDefault();
        stepMove(-step, 0, 'notes.movedLeft');
        break;
      case 'ArrowRight':
        e.preventDefault();
        stepMove(step, 0, 'notes.movedRight');
        break;
    }
  }

  function closeMenus() {
    if (nativePopover) {
      try {
        (colorPopoverRef.current as unknown as { hidePopover?: () => void })?.hidePopover?.();
        (movePopoverRef.current as unknown as { hidePopover?: () => void })?.hidePopover?.();
      } catch {
        // Ignore if already closed.
      }
    }
    setFallbackOpenMenu(null);
  }

  const colorTriggerProps = nativePopover
    ? ({ popovertarget: colorPopoverId } as Record<string, string>)
    : {};
  const moveTriggerProps = nativePopover
    ? ({ popovertarget: movePopoverId } as Record<string, string>)
    : {};
  const popoverAttrProps = nativePopover
    ? ({ popover: 'auto' } as Record<string, string>)
    : {};

  return (
    <article
      data-testid={`sticky-note-${note.id}`}
      data-dragging={dragging ? 'true' : undefined}
      style={{
        left: `${note.x}px`,
        top: `${note.y}px`,
        zIndex: dragging ? 9999 : note.zIndex,
        backgroundColor: vars.bg,
        borderColor: vars.border,
        transform: dragging
          ? `translate3d(${dragDelta.dx}px, ${dragDelta.dy}px, 0)`
          : `rotate(${tilt}deg)`,
      }}
      className="sticky-note-card group flex flex-col p-3.5 text-ink"
    >
      {/* Top header: drag handle + pin badge + quick edit */}
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <button
          ref={handleRef}
          type="button"
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerCancel}
          onLostPointerCapture={onHandleLostCapture}
          onKeyDown={onHandleKeyDown}
          aria-label={t('notes.dragHandleAria', { title: noteLabel })}
          className={cn(
            'sticky-note-handle inline-flex h-7 min-w-[48px] flex-1 items-center justify-start gap-1 rounded-lg px-2 text-xs font-semibold text-muted transition-colors hover:bg-ink/[0.08] hover:text-ink focus-visible:outline-2 focus-visible:outline-ink',
            dragging && 'dragging bg-ink/[0.08] text-ink',
          )}
        >
          <Icon name="drag_indicator" size={16} />
        </button>

        <div className="flex flex-none items-center gap-1">
          {note.tag && (
            <span
              style={{ color: vars.accent }}
              className="max-w-[96px] truncate rounded-full bg-ink/[0.07] px-2 py-0.5 text-[11px] font-bold"
            >
              {note.tag}
            </span>
          )}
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
              'sticky-note-action grid h-7 w-7 place-items-center rounded-lg transition-colors',
              note.pinned
                ? 'bg-ink text-on-ink'
                : 'text-muted opacity-80 hover:bg-ink/[0.08] hover:text-ink group-hover:opacity-100',
            )}
          >
            <Icon name="push_pin" size={14} />
          </button>
        </div>
      </div>

      {/* Note content — tap/click opens read-only preview when not selecting text */}
      <div
        onClick={() => {
          if (typeof window !== 'undefined' && window.getSelection?.()?.toString()) return;
          onOpen(note.id);
        }}
        className="min-h-[76px] flex-1 cursor-pointer"
      >
        {note.title && (
          <h3
            style={{ fontFamily: noteFontFamilyVar(note.font) }}
            className="mb-1 break-words text-[14.5px] font-bold leading-snug text-ink"
          >
            {note.title}
          </h3>
        )}
        <div className="max-h-[184px] overflow-hidden">
          <FormattedNoteContent
            content={note.content}
            color={note.color}
            font={note.font}
            fontSize={note.fontSize}
            variant="card"
            onToggleChecklistLine={
              onToggleChecklist
                ? (lineIndex) => onToggleChecklist(note.id, lineIndex)
                : undefined
            }
          />
        </div>
      </div>

      {/* Footer actions */}
      <footer
        style={{ borderColor: vars.border }}
        className="relative mt-3 flex items-center justify-between gap-1 border-t pt-2"
      >
        <div className="flex items-center gap-0.5">
          {/* Color picker popover trigger */}
          <button
            type="button"
            {...colorTriggerProps}
            onClick={
              nativePopover
                ? undefined
                : () => setFallbackOpenMenu((cur) => (cur === 'color' ? null : 'color'))
            }
            aria-label={t('notes.colorAria', { title: noteLabel })}
            title={t('notes.colorAria', { title: noteLabel })}
            className="sticky-note-action grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/[0.08] hover:text-ink"
          >
            <Icon name="palette" size={15} />
          </button>

          {(nativePopover || fallbackOpenMenu === 'color') && (
            <div
              ref={colorPopoverRef}
              id={colorPopoverId}
              {...popoverAttrProps}
              className={cn(
                'note-popover note-popover-anchored',
                !nativePopover && 'absolute bottom-full left-0 z-30 mb-1.5',
              )}
            >
              <div className="flex items-center gap-1.5">
                {NOTE_COLORS.map((c) => {
                  const swatch = noteSurfaceVars(c);
                  const selected = note.color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-label={t(`notes.colors.${c}`)}
                      aria-pressed={selected}
                      onClick={() => {
                        onChangeColor(note.id, c);
                        closeMenus();
                      }}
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
            </div>
          )}

          {/* Single-pointer accessible move menu */}
          <button
            type="button"
            {...moveTriggerProps}
            onClick={
              nativePopover
                ? undefined
                : () => setFallbackOpenMenu((cur) => (cur === 'move' ? null : 'move'))
            }
            aria-label={t('notes.moveMenuAria', { title: noteLabel })}
            title={t('notes.moveMenuAria', { title: noteLabel })}
            className="sticky-note-action grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/[0.08] hover:text-ink"
          >
            <Icon name="flip_to_front" size={15} />
          </button>

          {(nativePopover || fallbackOpenMenu === 'move') && (
            <div
              ref={movePopoverRef}
              id={movePopoverId}
              {...popoverAttrProps}
              className={cn(
                'note-popover note-popover-anchored min-w-[168px]',
                !nativePopover && 'absolute bottom-full left-8 z-30 mb-1.5',
              )}
            >
              <div className="grid grid-cols-3 gap-1">
                <span />
                <button
                  type="button"
                  aria-label={t('notes.moveUp')}
                  onClick={() => {
                    stepMove(0, -KEYBOARD_LARGE_STEP, 'notes.movedUp');
                    closeMenus();
                  }}
                  className="grid h-8 place-items-center rounded-lg hover:bg-panel"
                >
                  <Icon name="arrow_upward" size={15} />
                </button>
                <span />
                <button
                  type="button"
                  aria-label={t('notes.moveLeft')}
                  onClick={() => {
                    stepMove(-KEYBOARD_LARGE_STEP, 0, 'notes.movedLeft');
                    closeMenus();
                  }}
                  className="grid h-8 place-items-center rounded-lg hover:bg-panel"
                >
                  <Icon name="arrow_back" size={15} />
                </button>
                <button
                  type="button"
                  aria-label={t('notes.bringFront')}
                  title={t('notes.bringFront')}
                  onClick={() => {
                    onBringToFront(note.id);
                    onAnnounce(t('notes.broughtFront', { title: noteLabel }));
                    closeMenus();
                  }}
                  className="grid h-8 place-items-center rounded-lg hover:bg-panel"
                >
                  <Icon name="flip_to_front" size={15} />
                </button>
                <button
                  type="button"
                  aria-label={t('notes.moveRight')}
                  onClick={() => {
                    stepMove(KEYBOARD_LARGE_STEP, 0, 'notes.movedRight');
                    closeMenus();
                  }}
                  className="grid h-8 place-items-center rounded-lg hover:bg-panel"
                >
                  <Icon name="arrow_forward" size={15} />
                </button>
                <span />
                <button
                  type="button"
                  aria-label={t('notes.moveDown')}
                  onClick={() => {
                    stepMove(0, KEYBOARD_LARGE_STEP, 'notes.movedDown');
                    closeMenus();
                  }}
                  className="grid h-8 place-items-center rounded-lg hover:bg-panel"
                >
                  <Icon name="arrow_downward" size={15} />
                </button>
                <span />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onEdit(note.id)}
            aria-label={t('notes.editAria', { title: noteLabel })}
            title={t('notes.editAria', { title: noteLabel })}
            className="sticky-note-action grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/[0.08] hover:text-ink"
          >
            <Icon name="edit" size={15} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(note.id)}
            aria-label={t('notes.deleteAria', { title: noteLabel })}
            title={t('notes.deleteAria', { title: noteLabel })}
            className="sticky-note-action grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-bad-soft hover:text-bad"
          >
            <Icon name="delete" size={15} />
          </button>
        </div>
      </footer>
    </article>
  );
}
