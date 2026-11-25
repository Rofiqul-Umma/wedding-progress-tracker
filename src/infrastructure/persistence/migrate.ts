import type {
  BudgetItem,
  Contact,
  Lang,
  PlanCollectionKey,
  PlanState,
  SeserahanContent,
  SeserahanItem,
  ShoppingItem,
  Task,
  TrashItem,
  Vendor,
  VendorItem,
} from '@domain/entities/types';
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
]);

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => +(v as number) || 0;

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
    vendors: Array.isArray(s.vendors)
      ? (s.vendors as Obj[]).map((v) => ({
          ...(v as unknown as Vendor),
          // Field renamed email → social; carry legacy backups forward.
          social: str(v.social) || str(v.email),
          // Quote line items, added later. Legacy vendors get an empty list,
          // which keeps them behaving as flat-cost vendors.
          items: vendorItems(v.items),
          // Per-item icon, added later. '' means "use the category default".
          icon: str(v.icon),
        }))
      : [],
    budget: Array.isArray(s.budget) ? (s.budget as BudgetItem[]) : [],
    tasks: Array.isArray(s.tasks)
      ? (s.tasks as Obj[]).map((t) => ({
          ...(t as unknown as Task),
          icon: str(t.icon),
        }))
      : [],
    seserahan: Array.isArray(s.seserahan)
      ? (s.seserahan as Obj[]).map((i) => ({
          ...(i as unknown as SeserahanItem),
          // `url` / `image` were added after launch; legacy items lack them and
          // the form/preview code reads them as plain strings.
          url: str(i.url),
          image: str(i.image),
          // Bundle contents, added later still. Legacy items get an empty list,
          // which keeps them behaving as plain single-status trays.
          contents: seserahanContents(i.contents),
          icon: str(i.icon),
        }))
      : [],
    shopping: Array.isArray(s.shopping)
      ? (s.shopping as Obj[]).map((i) => ({
          ...(i as unknown as ShoppingItem),
          icon: str(i.icon),
        }))
      : [],
    contacts: Array.isArray(s.contacts)
      ? (s.contacts as Obj[]).map((c) => ({
          ...(c as unknown as Contact),
          // Field renamed email → social; carry legacy backups forward.
          social: str(c.social) || str(c.email),
        }))
      : [],
    guests: Array.isArray(s.guests)
      ? (s.guests as Obj[]).map((g) => {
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
          };
        })
      : [],
    trash: Array.isArray(s.trash)
      ? pruneExpiredTrash(
          (s.trash as Obj[])
            .map((entry): TrashItem | null => {
              const coll = str(entry.collection) as PlanCollectionKey;
              if (!VALID_COLLECTIONS.has(coll)) return null;
              if (!entry.data || typeof entry.data !== 'object') return null;
              return {
                id: str(entry.id) || uid(),
                collection: coll,
                label: str(entry.label),
                deletedAt: num(entry.deletedAt),
                data: entry.data as Record<string, unknown>,
              };
            })
            .filter((entry): entry is TrashItem => entry !== null),
        )
      : [],
  };
}
