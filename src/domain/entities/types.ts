import type {
  VendorStatus,
  SeserahanStatus,
  ShoppingStatus,
  RsvpStatus,
  GuestSide,
  GuestInvitationType,
} from '@domain/value-objects/status';

/** UI language. */
export type Lang = 'en' | 'id';

/** A file or image attached to an entity, stored inline as a data URL. */
export interface Attachment {
  /** Original filename, e.g. "quote.pdf". */
  name: string;
  /** MIME type, e.g. "image/jpeg" or "application/pdf". */
  type: string;
  /** The file contents as a base64 `data:` URL. */
  data: string;
}

/** One priced line on a vendor's quote. */
export interface VendorItem {
  id: string;
  name: string;
  qty: number;
  /** Unit price; the line total is `price * qty`. */
  price: number;
}

/** A wedding vendor (venue, caterer, photographer…). */
export interface Vendor {
  id: string;
  name: string;
  category: string;
  /** Free-text contact person, used when no `contactId` is linked. */
  contact: string;
  phone: string;
  /** Social media handle or website URL. */
  social: string;
  cost: number;
  /**
   * Quote line items. Empty for a flat-cost vendor; when non-empty the vendor's
   * cost is the sum of these rather than the `cost` field.
   */
  items: VendorItem[];
  status: VendorStatus;
  /** Chosen icon id; '' or absent falls back to the category. */
  icon?: string;
  /** Amount paid as a down payment (only meaningful when status is 'deposit'). */
  deposit?: number;
  notes: string;
  /** Optional link to a Contact entity. */
  contactId?: string;
}

/** A single budget line item. */
export interface BudgetItem {
  id: string;
  category: string;
  item: string;
  estimated: number;
  actual: number;
  paid: boolean;
}

/** A to-do / planning task. */
export interface Task {
  id: string;
  title: string;
  description?: string;
  /** ISO date `YYYY-MM-DD`, or '' when unset. */
  due: string;
  done: boolean;
  /** Present only while an unfinished task is in progress. */
  inProgress?: true;
  /** Category label, e.g. "Catering". */
  cat: string;
  /** Human-readable creation time, e.g. "09:05 AM". */
  created: string;
  /** Chosen icon id; '' or absent falls back to the category. */
  icon?: string;
  /** Optional reference link (product page, doc, inspiration). */
  url?: string;
  /** Optional attached file or image, stored inline. */
  attachment?: Attachment | null;
}

/** One thing inside a seserahan tray (a bundle line). */
export interface SeserahanContent {
  id: string;
  name: string;
  qty: number;
  done: boolean;
}

/** A seserahan (gift tray) item. */
export interface SeserahanItem {
  id: string;
  name: string;
  category: string;
  qty: number;
  cost: number;
  status: SeserahanStatus;
  /**
   * Bundle contents. Empty for a plain single item; when non-empty the tray's
   * status is derived from these rather than set by hand.
   */
  contents: SeserahanContent[];
  /** Chosen icon id; '' or absent falls back to the category. */
  icon?: string;
  /** Optional reference link (product page, inspiration). */
  url: string;
  /** Optional inline reference photo, stored as a data URL. */
  image: string;
  notes: string;
}

/** A shopping item needed for the wedding (decor, attire, favors…). */
export interface ShoppingItem {
  id: string;
  name: string;
  category: string;
  /** Where to buy it (shop name or marketplace). */
  store: string;
  /** Unit price. */
  price: number;
  /** Quantity to buy. */
  qty: number;
  status: ShoppingStatus;
  /** Chosen icon id; '' or absent falls back to the category. */
  icon?: string;
  /** Optional product / reference link. */
  url: string;
  /** Optional reference photo, stored inline as a data URL. */
  image: string;
  notes: string;
  /** Unix timestamp (ms) when status was last changed. */
  statusUpdatedAt?: number;
}

/** An important person (vendor coordinator, officiant, family…). */
export interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
  /** Social media profile or website URL (e.g. Instagram, TikTok). */
  social: string;
  notes: string;
}

/** An invited wedding guest. */
export interface Guest {
  id: string;
  name: string;
  /** Which side invited this guest ('p1' = Bride 1, 'p2' = Bride 2, 'both' = Mutual). */
  side?: GuestSide;
  /** Whether the guest receives a digital or physical invitation. */
  invitationType?: GuestInvitationType;
  category: string;
  rsvp: RsvpStatus;
  pax: number;
  table: string;
  phone: string;
  dietary: string;
  notes: string;
  cashAmount?: number;
  transferAmount?: number;
  giftDescription?: string;
}

/** Paper color tone for a sticky note. */
export type NoteColor = 'sand' | 'butter' | 'sage' | 'blush' | 'sky' | 'lavender';

/** Typography family for a sticky note. */
export type NoteFont = 'sans' | 'serif' | 'mono';

/** Body text size preset for a sticky note. */
export type NoteFontSize = 'sm' | 'md' | 'lg';

/** A freeform sticky note pinned on the corkboard. */
export interface StickyNote {
  id: string;
  title: string;
  content: string;
  color: NoteColor;
  pinned: boolean;
  /** Optional short category/tag label (e.g. "Venue", "Vows", "Ideas"). */
  tag?: string;
  /** Typography style ('sans' when omitted). */
  font?: NoteFont;
  /** Body text size ('md' when omitted). */
  fontSize?: NoteFontSize;
  /** Freeform corkboard X coordinate in px (>= 16). */
  x: number;
  /** Freeform corkboard Y coordinate in px (>= 16). */
  y: number;
  /** Stacking order on the corkboard (higher = closer to front). */
  zIndex: number;
  /** Unix timestamp (ms) when created. */
  createdAt: number;
  /** Unix timestamp (ms) when last updated. */
  updatedAt: number;
}

/** Top-level wedding details. */
export interface Wedding {
  p1: string;
  p2: string;
  /** ISO date `YYYY-MM-DD`, or '' when unset. */
  date: string;
  venue: string;
  budget: number;
  /** Partner 1's cartoon avatar as `"face:color"`, or '' for their initial. */
  avatar1: string;
  /** Partner 2's cartoon avatar as `"face:color"`, or '' for their initial. */
  avatar2: string;
}

/** App-wide preferences. */
export interface Settings {
  currency: string;
  lang: Lang;
}

/** A soft-deleted entity held in trash for restoration or permanent removal. */
export interface TrashItem {
  id: string;
  collection: PlanCollectionKey;
  label: string;
  deletedAt: number;
  data: Record<string, unknown>;
}

/** The entire persisted application state. */
export interface PlanState {
  settings: Settings;
  wedding: Wedding;
  vendors: Vendor[];
  budget: BudgetItem[];
  tasks: Task[];
  seserahan: SeserahanItem[];
  shopping: ShoppingItem[];
  contacts: Contact[];
  guests: Guest[];
  notes: StickyNote[];
  trash?: TrashItem[];
}

/** The array-typed collections of a plan (used for generic CRUD). */
export type PlanCollectionKey =
  | 'vendors'
  | 'budget'
  | 'tasks'
  | 'seserahan'
  | 'shopping'
  | 'contacts'
  | 'guests'
  | 'notes';

/** Collections synced as per-item documents in remote plan spaces. */
export type SyncCollectionKey = PlanCollectionKey | 'trash';
