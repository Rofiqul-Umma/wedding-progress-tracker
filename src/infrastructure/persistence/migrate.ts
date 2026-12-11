import type {
  BudgetItem,
  Contact,
  Lang,
  PlanCollectionKey,
  PlanState,
  SeserahanContent,
  SeserahanItem,
  ShoppingItem,
  StickyNote,
  Task,
  TrashItem,
  Vendor,
  VendorItem,
} from '@domain/entities/types';
import { DEFAULT_NOTE_COLOR, isNoteColor } from '@domain/value-objects/noteColors';
import { SHOP_ORDER, type ShoppingStatus } from '@domain/value-objects/status';
import {
  DEFAULT_NOTE_FONT,
  DEFAULT_NOTE_FONT_SIZE,
  isNoteFont,
  isNoteFontSize,
} from '@domain/value-objects/noteTypography';
import { BOARD_PADDING, defaultSlotPosition } from '@application/use-cases/notes';
import { uid } from '@application/use-cases/id';
import { pruneExpiredTrash } from '@application/use-cases/trash';

const VALID_COLLECTIONS = new Set<PlanCollectionKey>([
  'vendors',
  'budget',
  'tasks',
  'seserahan',
  'shopping',
  'contacts',
  'guests',
  'notes',
]);

type Obj = Record<string, unknown>;
const isPlainObj = (v: unknown): v is Obj => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const asObj = (v: unknown): Obj => (isPlainObj(v) ? v : {});
const asObjArray = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isPlainObj) : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const positiveAmount = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;

/** Coerce arbitrary parsed data into well-formed vendor quote line items. */
function vendorItems(v: unknown): VendorItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .map(asObj)
    .filter((i) => str(i.name).trim() !== '')
    .map((i) => ({
      id: str(i.id) || uid(),
      name: str(i.name),
      qty: Math.max(1, Math.round(num(i.qty)) || 1),
      price: Math.max(0, num(i.price)),
    }));
}

/** Coerce arbitrary parsed data into well-formed seserahan bundle contents. */
function seserahanContents(v: unknown): SeserahanContent[] {
  if (!Array.isArray(v)) return [];
  return v
    .map(asObj)
    .filter((c) => str(c.name).trim() !== '')
    .map((c) => ({
      id: str(c.id) || uid(),
      name: str(c.name),
      qty: Math.max(1, Math.round(num(c.qty)) || 1),
      done: c.done === true,
    }));
}

/**
 * Normalize an arbitrary parsed object (from localStorage or an imported
 * backup) into a well-formed PlanState. Fills defaults for missing settings,
 * language, wedding, and collections. Never throws.
 */
export function migrate(input: unknown): PlanState {
  const s = asObj(input);
  const settings = asObj(s.settings);
  const wedding = asObj(s.wedding);
  const lang: Lang = settings.lang === 'id' ? 'id' : 'en';

  return {
    settings: {
      currency: str(settings.currency) || 'USD',
      lang,
    },
    wedding: {
      p1: str(wedding.p1),
      p2: str(wedding.p2),
      date: str(wedding.date),
      venue: str(wedding.venue),
      budget: num(wedding.budget),
      // Cartoon avatars, added later. `parseAvatar` rejects anything it can't
      // draw, so a legacy or hostile value falls back to the partner's initial.
      avatar1: str(wedding.avatar1),
      avatar2: str(wedding.avatar2),
    },
    vendors: asObjArray(s.vendors).map((v) => ({
      ...(v as unknown as Vendor),
      id: str(v.id) || uid(),
      name: str(v.name),
      // Field renamed email → social; carry legacy backups forward.
      social: str(v.social) || str(v.email),
      // Quote line items, added later. Legacy vendors get an empty list,
      // which keeps them behaving as flat-cost vendors.
      items: vendorItems(v.items),
      // Per-item icon, added later. '' means "use the category default".
      icon: str(v.icon),
    })),
    budget: asObjArray(s.budget).map((b) => ({
      id: str(b.id) || uid(),
      item: str(b.item),
      category: str(b.category),
      estimated: num(b.estimated),
      actual: num(b.actual),
      paid: b.paid === true,
    })) as BudgetItem[],
    tasks: asObjArray(s.tasks).map(({ description, inProgress, ...fields }) => {
      const task: Task = {
        ...(fields as unknown as Task),
        id: str(fields.id) || uid(),
        title: str(fields.title),
        icon: str(fields.icon),
        done: fields.done === true,
      };
      if (typeof description === 'string') task.description = description.trim();
      if (!task.done && inProgress === true) task.inProgress = true;
      return task;
    }),
    seserahan: asObjArray(s.seserahan).map((i) => ({
      ...(i as unknown as SeserahanItem),
      id: str(i.id) || uid(),
      name: str(i.name),
      // `url` / `image` were added after launch; legacy items lack them and
      // the form/preview code reads them as plain strings.
      url: str(i.url),
      image: str(i.image),
      // Bundle contents, added later still. Legacy items get an empty list,
      // which keeps them behaving as plain single-status trays.
      contents: seserahanContents(i.contents),
      icon: str(i.icon),
    })),
    shopping: asObjArray(s.shopping).map((i) => {
      const statusRaw = str(i.status);
      const status: ShoppingStatus = (SHOP_ORDER as readonly string[]).includes(statusRaw)
        ? (statusRaw as ShoppingStatus)
        : 'toBuy';
      const statusUpdatedAt = positiveAmount(i.statusUpdatedAt);
      const baseItem: ShoppingItem = {
        ...(i as unknown as ShoppingItem),
        id: str(i.id) || uid(),
        name: str(i.name),
        category: str(i.category),
        store: str(i.store),
        price: Math.max(0, num(i.price)),
        qty: Math.max(1, Math.round(num(i.qty)) || 1),
        status,
        icon: str(i.icon),
        url: str(i.url),
        image: str(i.image),
        notes: str(i.notes),
      };
      if (statusUpdatedAt > 0) {
        baseItem.statusUpdatedAt = statusUpdatedAt;
      } else {
        delete baseItem.statusUpdatedAt;
      }
      return baseItem;
    }),
    contacts: asObjArray(s.contacts).map((c) => ({
      ...(c as unknown as Contact),
      id: str(c.id) || uid(),
      name: str(c.name),
      // Field renamed email → social; carry legacy backups forward.
      social: str(c.social) || str(c.email),
    })),
    guests: asObjArray(s.guests).map((g) => {
      const rsvpRaw = str(g.rsvp);
      const rsvp = rsvpRaw === 'attending' ? 'attending' : 'declined';
      const sideRaw = str(g.side);
      const side =
        sideRaw === 'p1' || sideRaw === 'p2' ? sideRaw : 'both';
      const invRaw = str(g.invitationType);
      const invitationType = invRaw === 'physical' ? 'physical' : 'digital';
      return {
        id: str(g.id) || uid(),
        name: str(g.name),
        side,
        invitationType,
        category: str(g.category),
        rsvp,
        pax: Math.max(1, Math.round(num(g.pax)) || 1),
        table: str(g.table),
        phone: str(g.phone),
        dietary: str(g.dietary),
        notes: str(g.notes),
        cashAmount: positiveAmount(g.cashAmount),
        transferAmount: positiveAmount(g.transferAmount),
        giftDescription: str(g.giftDescription).trim(),
      };
    }),
    notes: asObjArray(s.notes).map((n, index): StickyNote => {
      const slot = defaultSlotPosition(index);
      const x =
        typeof n.x === 'number' && Number.isFinite(n.x)
          ? Math.max(BOARD_PADDING, Math.round(n.x))
          : slot.x;
      const y =
        typeof n.y === 'number' && Number.isFinite(n.y)
          ? Math.max(BOARD_PADDING, Math.round(n.y))
          : slot.y;
      const zIndex =
        typeof n.zIndex === 'number' && Number.isFinite(n.zIndex) && n.zIndex > 0
          ? Math.round(n.zIndex)
          : index + 1;
      const createdAt = positiveAmount(n.createdAt);
      const updatedAt = positiveAmount(n.updatedAt) || createdAt;
      const baseNote: StickyNote = {
        id: str(n.id) || uid(),
        title: str(n.title),
        content: str(n.content),
        color: isNoteColor(n.color) ? n.color : DEFAULT_NOTE_COLOR,
        pinned: n.pinned === true,
        tag: str(n.tag).trim(),
        x,
        y,
        zIndex,
        createdAt,
        updatedAt,
      };
      if (isNoteFont(n.font) && n.font !== DEFAULT_NOTE_FONT) {
        baseNote.font = n.font;
      }
      if (isNoteFontSize(n.fontSize) && n.fontSize !== DEFAULT_NOTE_FONT_SIZE) {
        baseNote.fontSize = n.fontSize;
      }
      return baseNote;
    }),
    trash: pruneExpiredTrash(
      asObjArray(s.trash)
        .map((entry): TrashItem | null => {
          const coll = str(entry.collection) as PlanCollectionKey;
          if (!VALID_COLLECTIONS.has(coll)) return null;
          if (!isPlainObj(entry.data)) return null;
          return {
            id: str(entry.id) || uid(),
            collection: coll,
            label: str(entry.label),
            deletedAt: num(entry.deletedAt),
            data: entry.data,
          };
        })
        .filter((entry): entry is TrashItem => entry !== null),
    ),
  };
}
