import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NoteColor } from '@domain/entities/types';
import { NOTE_COLORS, noteSurfaceVars } from '@domain/value-objects/noteColors';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import {
  BOARD_MAX_COORD,
  BOARD_PADDING,
  NOTE_CARD_MIN_HEIGHT,
  effectiveNoteWidth,
} from '@application/use-cases/notes';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { EmptyRow, EmptyState } from '@presentation/components/ui/EmptyState';
import { Button } from '@presentation/components/ui/Button';
import { Card } from '@presentation/components/ui/Card';
import { Icon } from '@presentation/components/ui/Icon';
import { SegmentedFilter, type Segment } from '@presentation/components/ui/SegmentedFilter';
import { Select } from '@presentation/components/ui/Select';
import { NoteComposer } from '@presentation/components/notes/NoteComposer';
import { NoteListRow } from '@presentation/components/notes/NoteListRow';
import { StickyNoteCard } from '@presentation/components/notes/StickyNoteCard';
import { usePlan } from '@presentation/state/PlanStore';
import { useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { cn } from '@presentation/lib/cn';

type BoardFilter = 'all' | 'pinned' | NoteColor;
type MobileSegment = 'all' | 'pinned';
type MobileColorFilter = 'all' | NoteColor;

const MOBILE_QUERY = '(max-width: 640px)';

function supportsNativePopover(): boolean {
  return typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
}

function useIsMobileNotes(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia(MOBILE_QUERY);
    setIsMobile(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
}

export function NotesPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openNoteEditor, openPreview } = useUi();
  const matches = useSearchMatch();
  const {
    addNote,
    moveNote,
    bringNoteToFront,
    toggleNotePin,
    toggleNoteChecklistItem,
    changeNoteColor,
    tidyNotesBoard,
    deleteNote,
  } = usePlanActions();

  const isMobile = useIsMobileNotes();

  const [filter, setFilter] = useState<BoardFilter>('all');
  const [mobileSegment, setMobileSegment] = useState<MobileSegment>('all');
  const [mobileColor, setMobileColor] = useState<MobileColorFilter>('all');
  const [boardWidth, setBoardWidth] = useState<number>(900);
  const [announcement, setAnnouncement] = useState('');
  const [helpOpenFallback, setHelpOpenFallback] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const announceTimerRef = useRef<number | null>(null);
  const helpPopoverId = useId();
  const nativePopover = supportsNativePopover();

  const notes = useMemo(() => state.notes ?? [], [state.notes]);
  const pinnedCount = useMemo(() => notes.filter((n) => n.pinned).length, [notes]);

  useEffect(() => {
    if (isMobile) return undefined;
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setBoardWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMobile, notes.length]);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  function announce(message: string) {
    setAnnouncement('');
    window.setTimeout(() => setAnnouncement(message), 10);
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    announceTimerRef.current = window.setTimeout(() => {
      setAnnouncement('');
    }, 1400);
  }

  const colorsInUse = useMemo(() => {
    const set = new Set<NoteColor>();
    for (const n of notes) set.add(n.color);
    return NOTE_COLORS.filter((c) => set.has(c));
  }, [notes]);

  const visible = useMemo(() => {
    return notes
      .filter((n) => {
        if (filter === 'pinned') return n.pinned;
        if (filter !== 'all') return n.color === filter;
        return true;
      })
      .filter((n) =>
        matches(`${n.title} ${stripNoteFormatting(n.content)} ${n.content} ${n.tag || ''}`),
      );
  }, [notes, filter, matches]);

  const mobileVisible = useMemo(() => {
    return notes
      .filter((n) => (mobileSegment === 'pinned' ? n.pinned : true))
      .filter((n) => (mobileColor === 'all' ? true : n.color === mobileColor))
      .filter((n) =>
        matches(`${n.title} ${stripNoteFormatting(n.content)} ${n.content} ${n.tag || ''}`),
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, mobileSegment, mobileColor, matches]);

  const canvasDimensions = useMemo(() => {
    const cardW = effectiveNoteWidth(boardWidth);
    let maxRight = Math.max(boardWidth - 2, cardW + BOARD_PADDING * 2);
    let maxBottom = 420;
    for (const n of visible) {
      maxRight = Math.max(maxRight, n.x + cardW + BOARD_PADDING);
      maxBottom = Math.max(maxBottom, n.y + NOTE_CARD_MIN_HEIGHT + 80);
    }
    return {
      width: maxRight,
      height: maxBottom,
      maxX: Math.max(BOARD_MAX_COORD, maxRight - cardW - BOARD_PADDING),
      maxY: Math.max(BOARD_MAX_COORD, maxBottom - NOTE_CARD_MIN_HEIGHT - BOARD_PADDING),
    };
  }, [visible, boardWidth]);

  if (isMobile) {
    const mobileSegments: Segment<MobileSegment>[] = [
      { value: 'all', label: t('common.all'), count: notes.length },
      { value: 'pinned', label: t('notes.filterPinned'), count: pinnedCount },
    ];
    const colorOptions = [
      { value: 'all', label: t('notes.colorAll') },
      ...colorsInUse.map((c) => ({
        value: c,
        label: t(`notes.colors.${c}`),
      })),
    ];
    const pinnedRows = mobileVisible.filter((n) => n.pinned);
    const otherRows = mobileVisible.filter((n) => !n.pinned);
    const showGroupedSections =
      mobileSegment === 'all' && pinnedRows.length > 0 && otherRows.length > 0;

    return (
      <>
        <StatStrip
          items={[
            { label: t('notes.stripTotal'), value: notes.length },
            { label: t('notes.stripPinned'), value: pinnedCount },
          ]}
        />

        {!notes.length ? (
          <EmptyState
            icon="sticky_note_2"
            title={t('notes.emptyTitle')}
            text={t('notes.emptyText')}
            actionLabel={t('topbar.addNote')}
            onAction={() => openNoteEditor()}
          />
        ) : (
          <>
            <div className="my-2.5 mb-2 flex flex-col items-stretch gap-2">
              <SegmentedFilter
                options={mobileSegments}
                value={mobileSegment}
                onChange={setMobileSegment}
              />
              {colorsInUse.length > 1 && (
                <Select
                  id="notesColorFilter"
                  variant="compact"
                  value={mobileColor}
                  aria-label={t('notes.filterColorAria')}
                  options={colorOptions}
                  containerClassName="w-full"
                  onChange={(e) => setMobileColor(e.target.value as MobileColorFilter)}
                />
              )}
            </div>

            {mobileVisible.length === 0 ? (
              <EmptyRow>{t('notes.noFilter')}</EmptyRow>
            ) : showGroupedSections ? (
              <>
                <h3 className="mb-1 mt-3 text-base font-bold">
                  {t('notes.sectionPinned')}
                  <span className="ml-1 inline-grid h-5 min-w-[20px] place-items-center rounded-full bg-panel px-1.5 align-middle text-[11px] font-bold text-muted">
                    {pinnedRows.length}
                  </span>
                </h3>
                <Card>
                  {pinnedRows.map((note) => (
                    <NoteListRow
                      key={note.id}
                      note={note}
                      onOpen={(id) => openPreview({ kind: 'note', id })}
                      onTogglePin={toggleNotePin}
                    />
                  ))}
                </Card>

                <h3 className="mb-1 mt-4 text-base font-bold">
                  {t('notes.sectionOthers')}
                  <span className="ml-1 inline-grid h-5 min-w-[20px] place-items-center rounded-full bg-panel px-1.5 align-middle text-[11px] font-bold text-muted">
                    {otherRows.length}
                  </span>
                </h3>
                <Card>
                  {otherRows.map((note) => (
                    <NoteListRow
                      key={note.id}
                      note={note}
                      onOpen={(id) => openPreview({ kind: 'note', id })}
                      onTogglePin={toggleNotePin}
                    />
                  ))}
                </Card>
              </>
            ) : (
              <Card className="mt-2.5">
                {mobileVisible.map((note) => (
                  <NoteListRow
                    key={note.id}
                    note={note}
                    onOpen={(id) => openPreview({ kind: 'note', id })}
                    onTogglePin={toggleNotePin}
                  />
                ))}
              </Card>
            )}
          </>
        )}
      </>
    );
  }

  const helpTriggerProps = nativePopover
    ? ({ popovertarget: helpPopoverId } as Record<string, string>)
    : {};
  const helpPopoverAttrProps = nativePopover
    ? ({ popover: 'auto' } as Record<string, string>)
    : {};

  return (
    <div className="flex flex-col gap-4">
      <StatStrip
        items={[
          { label: t('notes.stripTotal'), value: notes.length },
          { label: t('notes.stripPinned'), value: pinnedCount },
        ]}
      />

      <NoteComposer
        onCreate={(input) => {
          addNote(input, boardWidth);
        }}
      />

      {/* Polite live region registered on mount for drag & keyboard move feedback */}
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>

      {notes.length > 0 && (
        <div className="notes-toolbar">
          <div
            role="group"
            aria-label={t('notes.filterColorAria')}
            className="notes-filter-chips"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              aria-pressed={filter === 'all'}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-bold transition-colors',
                filter === 'all'
                  ? 'border-ink bg-ink text-on-ink'
                  : 'border-line-2 bg-app text-muted hover:bg-panel hover:text-ink',
              )}
            >
              {t('notes.filterAll')}
            </button>
            {pinnedCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter((cur) => (cur === 'pinned' ? 'all' : 'pinned'))}
                aria-pressed={filter === 'pinned'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-colors',
                  filter === 'pinned'
                    ? 'border-ink bg-ink text-on-ink'
                    : 'border-line-2 bg-app text-muted hover:bg-panel hover:text-ink',
                )}
              >
                <Icon name="push_pin" size={12} />
                {t('notes.filterPinned')} ({pinnedCount})
              </button>
            )}
            {colorsInUse.map((c) => {
              const swatch = noteSurfaceVars(c);
              const active = filter === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilter((cur) => (cur === c ? 'all' : c))}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors',
                    active
                      ? 'border-ink bg-ink text-on-ink'
                      : 'border-line-2 bg-app text-muted hover:bg-panel hover:text-ink',
                  )}
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: swatch.bg, borderColor: swatch.border }}
                    className="h-3 w-3 rounded-full border"
                  />
                  {t(`notes.colors.${c}`)}
                </button>
              );
            })}
          </div>

          <div className="notes-toolbar-actions relative">
            <Button
              type="button"
              variant="default"
              size="sm"
              icon="dashboard_customize"
              onClick={() => {
                tidyNotesBoard(boardWidth);
                announce(t('notes.tidyDone'));
              }}
            >
              {t('notes.tidyBoard')}
            </Button>

            <button
              type="button"
              {...helpTriggerProps}
              onClick={
                nativePopover ? undefined : () => setHelpOpenFallback((o) => !o)
              }
              aria-label={t('notes.helpAria')}
              title={t('notes.helpAria')}
              className="sticky-note-action grid h-9 w-9 place-items-center rounded-xl border border-line-2 bg-app text-muted transition-colors hover:bg-panel hover:text-ink"
            >
              <Icon name="help_outline" size={17} />
            </button>

            {(nativePopover || helpOpenFallback) && (
              <div
                id={helpPopoverId}
                {...helpPopoverAttrProps}
                className={cn(
                  'note-popover note-popover-anchored w-[min(18rem,calc(100vw-2rem-var(--sa-left)-var(--sa-right)))] p-3.5 text-xs leading-relaxed',
                  !nativePopover && 'absolute right-0 top-full z-30 mt-1.5',
                )}
              >
                <div className="mb-1.5 font-bold text-ink">{t('notes.helpTitle')}</div>
                <ul className="m-0 list-disc space-y-1 pl-4 text-muted">
                  <li>{t('notes.helpDrag')}</li>
                  <li>{t('notes.helpKeyboard')}</li>
                  <li>{t('notes.helpSave')}</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {!notes.length ? (
        <EmptyState
          icon="sticky_note_2"
          title={t('notes.emptyTitle')}
          text={t('notes.emptyText')}
          actionLabel={t('topbar.addNote')}
          onAction={() => openNoteEditor()}
        />
      ) : visible.length === 0 ? (
        <EmptyRow>{t('notes.noFilter')}</EmptyRow>
      ) : (
        <div
          ref={viewportRef}
          data-testid="corkboard-viewport"
          className="corkboard-viewport min-h-[min(62dvh,540px)] w-full"
        >
          <div
            data-testid="corkboard-canvas"
            style={{
              width: `${canvasDimensions.width}px`,
              height: `${canvasDimensions.height}px`,
            }}
            className="corkboard-canvas"
          >
            {visible.map((note) => (
              <StickyNoteCard
                key={note.id}
                note={note}
                maxX={canvasDimensions.maxX}
                maxY={canvasDimensions.maxY}
                onMove={(id, x, y) => moveNote(id, x, y)}
                onBringToFront={bringNoteToFront}
                onTogglePin={toggleNotePin}
                onToggleChecklist={toggleNoteChecklistItem}
                onChangeColor={changeNoteColor}
                onOpen={(id) => openPreview({ kind: 'note', id })}
                onEdit={(id) => openNoteEditor(id)}
                onDelete={deleteNote}
                onAnnounce={announce}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
