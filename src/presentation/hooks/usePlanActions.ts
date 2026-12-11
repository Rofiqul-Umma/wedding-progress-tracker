import { useTranslation } from 'react-i18next';
import { usePlan } from '@presentation/state/PlanStore';
import { useToast } from '@presentation/hooks/useToast';
import {
  deleteTask,
  setTaskStage,
  toggleTaskChecklistItem,
  toggleTaskDone,
} from '@application/use-cases/tasks';
import {
  toggleBudgetPaid,
  deleteBudgetItem,
} from '@application/use-cases/budget';
import {
  cycleSeserahanStatus,
  deleteSeserahan,
  toggleSeserahanContent,
} from '@application/use-cases/seserahan';
import {
  applyShoppingStatusChange,
  deleteShopping,
  prepareShoppingStatusChange,
} from '@application/use-cases/shopping';
import { deleteVendor } from '@application/use-cases/vendors';
import { deleteContact } from '@application/use-cases/contacts';
import {
  deleteGuest,
  cycleGuestRsvp,
} from '@application/use-cases/guests';
import {
  addNote,
  bringNoteToFront,
  changeNoteColor,
  deleteNote,
  moveNote,
  tidyNotesBoard,
  toggleNoteChecklistItem,
  toggleNotePin,
  updateNote,
  type AddNoteInput,
  type UpdateNotePatch,
} from '@application/use-cases/notes';
import {
  emptyTrash,
  insertAndUntrash,
  moveToTrash,
  permanentlyDeleteFromTrash,
  restoreFromTrash,
} from '@application/use-cases/trash';
import {
  nextRsvpStatus,
  nextSeserahanStatus,
  type ShoppingStatus,
} from '@domain/value-objects/status';
import type { NoteColor, PlanCollectionKey, PlanState } from '@domain/entities/types';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { seed, sampleGuests } from '@infrastructure/persistence/seed';
import { migrate } from '@infrastructure/persistence/migrate';
import { clearData, serializePlan } from '@application/use-cases/data';
import { isValidImport } from '@application/dto/importValidation';

const ENTITY_LABEL_KEY: Record<PlanCollectionKey, string> = {
  vendors: 'entity.vendor',
  budget: 'entity.expense',
  tasks: 'entity.task',
  seserahan: 'entity.seserahan',
  shopping: 'entity.shopping',
  contacts: 'entity.contact',
  guests: 'entity.guest',
  notes: 'entity.note',
};

/**
 * Imperative plan mutations that pair a pure use case with a toast (and, for
 * deletes, an Undo action). The Settings modal wires save/import here too.
 */
export function usePlanActions() {
  const { state, setState } = usePlan();
  const toast = useToast();
  const { t } = useTranslation();

  function toggleTask(id: string) {
    const task = state.tasks.find((x) => x.id === id);
    if (!task) return;
    setState((s) => toggleTaskDone(s, id));
    toast(task.done ? t('toast.taskTodo') : t('toast.taskComplete'));
  }

  function moveTask(id: string, stage: TaskStage) {
    const task = state.tasks.find((item) => item.id === id);
    if (!task || taskStage(task) === stage) return false;

    setState((s) => setTaskStage(s, id, stage));
    toast(t('tasks.moved', { name: task.title, stage: t(`tasks.stage.${stage}`) }));
    return true;
  }

  function toggleTaskChecklistItemAction(id: string, lineIndex: number) {
    setState((s) => toggleTaskChecklistItem(s, id, lineIndex));
  }

  function togglePaid(id: string) {
    const item = state.budget.find((x) => x.id === id);
    setState((s) => toggleBudgetPaid(s, id));
    toast(item && !item.paid ? t('toast.paid') : t('toast.unpaid'));
  }

  function cycleSeserahan(id: string) {
    const item = state.seserahan.find((x) => x.id === id);
    // A bundle takes its status from its checklist; there is nothing to cycle.
    if (item?.contents.length) return;
    setState((s) => cycleSeserahanStatus(s, id));
    if (item) {
      const next = nextSeserahanStatus(item.status);
      toast(t('seserahan.advanced', { name: item.name, status: t(`status.ses.${next}`) }));
    }
  }

  // No toast: ticking is high-frequency and the checkbox is its own feedback.
  function toggleSeserahanContentAction(itemId: string, contentId: string) {
    setState((s) => toggleSeserahanContent(s, itemId, contentId));
  }

  function changeShoppingStatus(id: string, status: ShoppingStatus) {
    const change = prepareShoppingStatusChange(state, id, status);
    const item = state.shopping.find((item) => item.id === id);
    if (!change || !item) return false;

    setState((s) => applyShoppingStatusChange(s, change));
    toast(t('shopping.advanced', { name: item.name, status: t(`status.shop.${status}`) }), {
      action: t('toast.undo'),
      onAction: () => setState((s) => applyShoppingStatusChange(s, {
        id,
        before: change.after,
        after: change.before,
      })),
    });
    return true;
  }

  function softDelete<T extends { id: string }>(
    collection: PlanCollectionKey,
    remove: (s: PlanState, id: string) => { state: PlanState; removed: T | null; index: number },
    id: string,
  ) {
    const pre = remove(state, id);
    if (!pre.removed) return;
    const itemToRestore = pre.removed;
    const indexToRestore = pre.index;

    setState((s) => {
      const r = remove(s, id);
      if (!r.removed) return s;
      return moveToTrash(r.state, collection, r.removed);
    });

    const label = t(ENTITY_LABEL_KEY[collection]);
    toast(t('toast.removed', { label }), {
      icon: 'delete',
      action: t('toast.undo'),
      onAction: () => {
        setState((s) => insertAndUntrash(s, collection, itemToRestore, indexToRestore));
        toast(t('toast.restoredItem', { label }));
      },
    });
  }

  function deleteShoppingAction(id: string) {
    softDelete('shopping', deleteShopping, id);
  }

  function deleteVendorAction(id: string) {
    softDelete('vendors', deleteVendor, id);
  }

  function deleteBudgetAction(id: string) {
    softDelete('budget', deleteBudgetItem, id);
  }

  function deleteTaskAction(id: string) {
    softDelete('tasks', deleteTask, id);
  }

  function deleteSeserahanAction(id: string) {
    softDelete('seserahan', deleteSeserahan, id);
  }

  function deleteContactAction(id: string) {
    softDelete('contacts', deleteContact, id);
  }

  function cycleGuestRsvpAction(id: string) {
    const item = state.guests.find((x) => x.id === id);
    setState((s) => cycleGuestRsvp(s, id));
    if (item) {
      const next = nextRsvpStatus(item.rsvp);
      toast(t(`status.rsvp.${next}`));
    }
  }

  function deleteGuestAction(id: string) {
    softDelete('guests', deleteGuest, id);
  }

  function addNoteAction(input: AddNoteInput, boardWidth?: number) {
    setState((s) => addNote(s, input, boardWidth));
  }

  function updateNoteAction(id: string, patch: UpdateNotePatch) {
    setState((s) => updateNote(s, id, patch));
  }

  function moveNoteAction(
    id: string,
    x: number,
    y: number,
    bringToFront: boolean = true,
    maxX?: number,
    maxY?: number,
  ) {
    setState((s) => moveNote(s, id, x, y, bringToFront, maxX, maxY));
  }

  function bringNoteToFrontAction(id: string) {
    setState((s) => bringNoteToFront(s, id));
  }

  function toggleNotePinAction(id: string) {
    setState((s) => toggleNotePin(s, id));
  }

  // Instant checklist feedback inside card/preview without toast chatter.
  function toggleNoteChecklistItemAction(id: string, lineIndex: number) {
    setState((s) => toggleNoteChecklistItem(s, id, lineIndex));
  }

  function changeNoteColorAction(id: string, color: NoteColor) {
    setState((s) => changeNoteColor(s, id, color));
  }

  function tidyNotesBoardAction(boardWidth?: number) {
    setState((s) => tidyNotesBoard(s, boardWidth));
    toast(t('notes.tidyDone'));
  }

  function deleteNoteAction(id: string) {
    softDelete('notes', deleteNote, id);
  }

  function restoreTrashItem(trashId: string) {
    const entry = (state.trash ?? []).find((t) => t.id === trashId);
    setState((s) => restoreFromTrash(s, trashId).state);
    if (entry) {
      toast(t('toast.restoredItem', { label: t(ENTITY_LABEL_KEY[entry.collection]) }));
    }
  }

  function purgeTrashItem(trashId: string) {
    setState((s) => permanentlyDeleteFromTrash(s, trashId));
  }

  function clearTrash() {
    setState((s) => emptyTrash(s));
    toast(t('trash.emptied'));
  }

  function loadSample() {
    setState(seed());
    toast(t('toast.sampleLoaded'));
  }

  function loadSampleGuests() {
    setState((s) => ({ ...s, guests: sampleGuests() }));
    toast(t('toast.sampleLoaded'));
  }

  function clearAll() {
    setState((s) => clearData(s));
    toast(t('toast.cleared'));
  }

  function exportData() {
    try {
      const blob = new Blob([serializePlan(state)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const name = `${state.wedding.p1 || 'wedding'}-${state.wedding.p2 || 'plan'}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      a.href = url;
      a.download = `evermore-${name}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(t('toast.exported'));
    } catch {
      toast(t('toast.exportFail'));
    }
  }

  function importData(file: File, onDone?: () => void) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data: unknown = JSON.parse(String(reader.result));
        if (!isValidImport(data)) throw new Error('bad');
        setState(migrate(data));
        toast(t('toast.restored'));
        onDone?.();
      } catch {
        toast(t('toast.importFail'));
      }
    };
    reader.readAsText(file);
  }

  return {
    toggleTask,
    moveTask,
    toggleTaskChecklistItem: toggleTaskChecklistItemAction,
    togglePaid,
    cycleSeserahan,
    toggleSeserahanContent: toggleSeserahanContentAction,
    changeShoppingStatus,
    deleteVendor: deleteVendorAction,
    deleteBudget: deleteBudgetAction,
    deleteTask: deleteTaskAction,
    deleteSeserahan: deleteSeserahanAction,
    deleteShopping: deleteShoppingAction,
    deleteContact: deleteContactAction,
    cycleGuestRsvp: cycleGuestRsvpAction,
    deleteGuest: deleteGuestAction,
    addNote: addNoteAction,
    updateNote: updateNoteAction,
    moveNote: moveNoteAction,
    bringNoteToFront: bringNoteToFrontAction,
    toggleNotePin: toggleNotePinAction,
    toggleNoteChecklistItem: toggleNoteChecklistItemAction,
    changeNoteColor: changeNoteColorAction,
    tidyNotesBoard: tidyNotesBoardAction,
    deleteNote: deleteNoteAction,
    loadSample,
    loadSampleGuests,
    clearAll,
    exportData,
    importData,
    restoreTrashItem,
    purgeTrashItem,
    clearTrash,
  };
}
