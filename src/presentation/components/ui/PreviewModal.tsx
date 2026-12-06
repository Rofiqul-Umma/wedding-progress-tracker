import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ModalShell } from './ModalShell';
import { Icon } from './Icon';
import { Button } from './Button';
import { Chip, type ChipVariant } from './Chip';
import { Avatar } from './Avatar';
import { Check } from './Check';
import { TaskDetail } from '@presentation/components/dashboard/TaskDetail';
import { FormattedNoteContent } from '@presentation/components/notes/FormattedNoteContent';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { useFormat } from '@presentation/hooks/useFormat';
import { categoryColor } from '@domain/value-objects/status';
import { categoryLabel } from '@domain/value-objects/categories';
import { itemIcon } from '@domain/value-objects/icons';
import { noteSurfaceVars } from '@domain/value-objects/noteColors';
import { noteFontFamilyVar } from '@domain/value-objects/noteTypography';
import { contentsProgress, effectiveGuestInvitationType, effectiveGuestSide, effectiveSeserahanStatus } from '@domain/services/progress';
import { effectiveVendorCost } from '@domain/services/budget';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import { cn } from '@presentation/lib/cn';
import { guestContributions } from '@presentation/lib/guestContributions';
import {
  RSVP_CHIP_VARIANT,
  type VendorStatus,
  type SeserahanStatus,
  type ShoppingStatus,
} from '@domain/value-objects/status';
import type {
  Guest,
  Vendor,
  ShoppingItem,
  SeserahanItem,
  StickyNote,
} from '@domain/entities/types';

type Money = ReturnType<typeof useFormat>['money'];
type FormatDate = ReturnType<typeof useFormat>['date'];

const VENDOR_CHIP: Record<VendorStatus, ChipVariant> = {
  paid: 'dark',
  deposit: 'warn',
  booked: 'lime',
  inquiry: 'gray',
};
const SHOP_CHIP: Record<ShoppingStatus, ChipVariant> = {
  toBuy: 'gray',
  ordered: 'warn',
  purchased: 'lime',
};
const SES_CHIP: Record<SeserahanStatus, ChipVariant> = {
  pending: 'gray',
  onProgress: 'warn',
  finished: 'lime',
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-4 grid min-w-0 gap-1.5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      {children}
    </div>
  );
}

function Header({
  eyebrow,
  category,
  title,
  icon,
}: {
  eyebrow: string;
  category: string;
  title: string;
  /** The item's own icon choice, if any; falls back to the category default. */
  icon?: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <Avatar color={categoryColor(category)} icon={itemIcon(icon, category)} />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-bold uppercase tracking-wide text-muted">
          {eyebrow}
        </div>
        <h3 className="break-words text-lg font-bold leading-tight">{title}</h3>
      </div>
    </div>
  );
}

function Notes({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <Field label={label}>
      <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{value}</p>
    </Field>
  );
}

function Footer({
  onEdit,
  onDelete,
  t,
}: {
  onEdit: () => void;
  onDelete: () => void;
  t: TFunction;
}) {
  return (
    <div className="mt-6 flex gap-2.5 border-t border-line pt-5">
      <Button variant="default" icon="edit" onClick={onEdit} className="flex-1">
        {t('common.edit')}
      </Button>
      <Button variant="dangerGhost" icon="delete" onClick={onDelete}>
        {t('common.delete')}
      </Button>
    </div>
  );
}

function VendorBody({
  v,
  linkedName,
  onContact,
  t,
  money,
}: {
  v: Vendor;
  linkedName: string | null;
  onContact: () => void;
  t: TFunction;
  money: Money;
}) {
  const person = linkedName ?? v.contact ?? '';
  const items = v.items ?? [];
  return (
    <>
      <Header
        eyebrow={t('entity.vendor')}
        category={v.category}
        title={v.name}
        icon={v.icon}
      />
      <Field label={t('forms.vendor.status')}>
        <span>
          <Chip variant={VENDOR_CHIP[v.status]} dot>
            {t(`status.vendor.${v.status}`)}
          </Chip>
        </span>
      </Field>
      {items.length > 0 && (
        <Field label={t('vendors.itemsTitle', { count: items.length })}>
          {/* `min-w-0` throughout: a grid/flex child defaults to a min-content
              floor, which the fixed-width figures would push past the dialog. */}
          <div className="grid min-w-0 gap-2">
            {items.map((item) => (
              <div key={item.id} className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
                  {item.name}
                </span>
                {item.qty > 1 && <Chip variant="gray">×{item.qty}</Chip>}
                {/* The unit price is the least useful of the three when space
                    runs out — it is recoverable from the line total and qty. */}
                <span className="flex-none text-[12px] text-faint tnum max-[420px]:hidden">
                  {money(item.price)}
                </span>
                <span className="flex-none text-right text-[13.5px] font-semibold tnum">
                  {money(item.price * item.qty)}
                </span>
              </div>
            ))}
            <div className="flex min-w-0 items-center justify-between border-t border-line pt-2">
              <span className="text-[12.5px] font-bold text-muted">
                {t('preview.total')}
              </span>
              <span className="text-[14px] font-extrabold tnum">
                {money(effectiveVendorCost(v))}
              </span>
            </div>
          </div>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3.5">
        <Field label={t('forms.vendor.category')}>
          <span className="text-[13.5px] font-semibold">
            {categoryLabel(v.category, t) || '—'}
          </span>
        </Field>
        <Field label={t('forms.vendor.cost')}>
          <span className="text-[13.5px] font-semibold tnum">
            {money(effectiveVendorCost(v))}
          </span>
        </Field>
      </div>
      {v.status === 'deposit' && (v.deposit ?? 0) > 0 && (
        <Field label={t('forms.vendor.deposit')}>
          <span className="text-[13.5px] font-semibold text-warn tnum">
            {money(v.deposit || 0)}
          </span>
        </Field>
      )}
      {person && (
        <Field label={t('forms.vendor.contactPerson')}>
          {linkedName ? (
            <button
              type="button"
              onClick={onContact}
              className="inline-flex items-center gap-1.5 self-start text-[13.5px] font-semibold text-info hover:underline"
            >
              <Icon name="link" size={16} />
              {person}
            </button>
          ) : (
            <span className="text-[13.5px] font-semibold">{person}</span>
          )}
        </Field>
      )}
      {v.phone && (
        <Field label={t('forms.vendor.phone')}>
          <span className="text-[13.5px] font-semibold">{v.phone}</span>
        </Field>
      )}
      {v.social && safeExternalUrl(v.social) && (
        <Field label={t('forms.vendor.social')}>
          <a
            href={safeExternalUrl(v.social)!}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-info hover:underline"
          >
            <Icon name="public" size={16} />
            <span className="truncate">{v.social}</span>
          </a>
        </Field>
      )}
      <Notes label={t('forms.vendor.notes')} value={v.notes} />
    </>
  );
}

function ShoppingBody({
  item,
  onViewImage,
  t,
  money,
}: {
  item: ShoppingItem;
  onViewImage: (src: string, alt: string) => void;
  t: TFunction;
  money: Money;
}) {
  const qty = Math.max(1, +item.qty || 1);
  const lineTotal = (+item.price || 0) * qty;
  return (
    <>
      <Header
        eyebrow={t('entity.shopping')}
        category={item.category}
        title={item.name}
        icon={item.icon}
      />
      {item.image && (
        <button
          type="button"
          onClick={() => onViewImage(item.image, item.name)}
          className="mb-4 block w-full"
        >
          <img
            src={item.image}
            alt={item.name}
            className="max-h-48 w-full rounded-xl border border-line-2 object-cover"
          />
        </button>
      )}
      <Field label={t('forms.shopping.status')}>
        <span>
          <Chip variant={SHOP_CHIP[item.status]} dot>
            {t(`status.shop.${item.status}`)}
          </Chip>
        </span>
      </Field>
      <div className="grid grid-cols-2 gap-3.5">
        <Field label={t('forms.shopping.category')}>
          <span className="text-[13.5px] font-semibold">
            {categoryLabel(item.category, t) || '—'}
          </span>
        </Field>
        <Field label={t('forms.shopping.store')}>
          <span className="text-[13.5px] font-semibold">{item.store || '—'}</span>
        </Field>
        <Field label={t('forms.shopping.price')}>
          <span className="text-[13.5px] font-semibold tnum">{money(+item.price || 0)}</span>
        </Field>
        <Field label={t('forms.shopping.qty')}>
          <span className="text-[13.5px] font-semibold tnum">{qty}</span>
        </Field>
      </div>
      {lineTotal > 0 && (
        <Field label={t('preview.total')}>
          <span className="text-[15px] font-extrabold tnum">{money(lineTotal)}</span>
        </Field>
      )}
      {item.url && safeExternalUrl(item.url) && (
        <Field label={t('forms.shopping.url')}>
          <a
            href={safeExternalUrl(item.url)!}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-info hover:underline"
          >
            <Icon name="link" size={16} />
            <span className="truncate">{item.url}</span>
          </a>
        </Field>
      )}
      <Notes label={t('forms.shopping.notes')} value={item.notes} />
    </>
  );
}

function SeserahanBody({
  item,
  onViewImage,
  onToggleContent,
  t,
  money,
}: {
  item: SeserahanItem;
  onViewImage: (src: string, alt: string) => void;
  onToggleContent: (contentId: string) => void;
  t: TFunction;
  money: Money;
}) {
  const progress = contentsProgress(item);
  const status = effectiveSeserahanStatus(item);
  return (
    <>
      <Header
        eyebrow={t('entity.seserahan')}
        category={item.category}
        title={item.name}
        icon={item.icon}
      />
      {item.image && (
        <button
          type="button"
          onClick={() => onViewImage(item.image, item.name)}
          className="mb-4 block w-full"
        >
          <img
            src={item.image}
            alt={item.name}
            className="max-h-48 w-full rounded-xl border border-line-2 object-cover"
          />
        </button>
      )}
      <Field label={t('forms.seserahan.status')}>
        <span>
          <Chip variant={SES_CHIP[status]} dot>
            {t(`status.ses.${status}`)}
          </Chip>
        </span>
      </Field>
      {progress && (
        <Field
          label={t('seserahan.contentsTitle', {
            done: progress.done,
            total: progress.total,
          })}
        >
          <div className="grid gap-2">
            {item.contents.map((content) => (
              <div key={content.id} className="flex items-center gap-2.5">
                <Check
                  checked={content.done}
                  onChange={() => onToggleContent(content.id)}
                  label={t('seserahan.contentsToggleAria', { name: content.name })}
                />
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate text-[13.5px] font-semibold',
                    content.done && 'text-muted line-through',
                  )}
                >
                  {content.name}
                </span>
                {content.qty > 1 && <Chip variant="gray">×{content.qty}</Chip>}
              </div>
            ))}
            <p className="text-[12px] text-faint">{t('seserahan.derivedNote')}</p>
          </div>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3.5">
        <Field label={t('forms.seserahan.category')}>
          <span className="text-[13.5px] font-semibold">
            {categoryLabel(item.category, t) || '—'}
          </span>
        </Field>
        <Field label={t('forms.seserahan.qty')}>
          <span className="text-[13.5px] font-semibold tnum">
            {Math.max(1, +item.qty || 1)}
          </span>
        </Field>
      </div>
      {(+item.cost || 0) > 0 && (
        <Field label={t('forms.seserahan.cost')}>
          <span className="text-[13.5px] font-semibold tnum">{money(item.cost)}</span>
        </Field>
      )}
      {item.url && safeExternalUrl(item.url) && (
        <Field label={t('forms.seserahan.url')}>
          <a
            href={safeExternalUrl(item.url)!}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-info hover:underline"
          >
            <Icon name="link" size={16} />
            <span className="truncate">{item.url}</span>
          </a>
        </Field>
      )}
      <Notes label={t('forms.seserahan.notes')} value={item.notes} />
    </>
  );
}

function GuestBody({
  g,
  sideLabel,
  t,
  money,
}: {
  g: Guest;
  sideLabel: string;
  t: TFunction;
  money: Money;
}) {
  const invitationType = effectiveGuestInvitationType(g);
  return (
    <>
      <div className="mb-5 flex items-start gap-3">
        <Avatar color={categoryColor(g.category || g.name)} letter={g.name[0] || '?'} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {categoryLabel(g.category, t) || t('guests.guest')}
          </div>
          <h3 className="break-words text-lg font-bold leading-tight">{g.name}</h3>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        <Chip variant={RSVP_CHIP_VARIANT[g.rsvp] as ChipVariant} dot>
          {t(`status.rsvp.${g.rsvp}`)}
        </Chip>
        <Chip variant="lime">{sideLabel}</Chip>
        <Chip variant="gray">
          {invitationType === 'physical' ? t('guests.invPhysical') : t('guests.invDigital')}
        </Chip>
      </div>

      <Field label={t('forms.guest.pax')}>
        <span className="text-[13.5px] font-semibold">
          {t('guests.paxUnit', { count: g.pax || 1 })}
        </span>
      </Field>

      {g.phone && (
        <Field label={t('forms.guest.phone')}>
          <a
            href={`tel:${g.phone}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:underline"
          >
            <Icon name="call" size={15} />
            <span>{g.phone}</span>
          </a>
        </Field>
      )}

      <Notes label={t('forms.guest.notes')} value={g.notes || ''} />
      {(() => {
        const contributions = guestContributions(g, money);
        if (!contributions.length) return null;
        return (
          <div className="mt-4 border-t border-line pt-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-wide text-muted">
              {t('guests.contributionsHeading')}
            </div>
            {contributions.map(({ kind, detail }) => (
              <Field key={kind} label={t(`guests.${kind}`)}>
                {kind === 'gift' ? (
                  <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
                    {detail}
                  </p>
                ) : (
                  <span className="text-[15px] font-bold tnum">{detail}</span>
                )}
              </Field>
            ))}
          </div>
        );
      })()}
    </>
  );
}

function NoteBody({
  note,
  onTogglePin,
  onToggleChecklistLine,
  t,
  date,
}: {
  note: StickyNote;
  onTogglePin: () => void;
  onToggleChecklistLine: (lineIndex: number) => void;
  t: TFunction;
  date: FormatDate;
}) {
  const vars = noteSurfaceVars(note.color);
  const title = note.title.trim() || t('notes.untitled');

  return (
    <>
      <div className="mb-5 flex items-start gap-3">
        <div
          aria-hidden="true"
          style={{
            backgroundColor: vars.bg,
            borderColor: vars.border,
            color: vars.accent,
          }}
          className="grid h-[42px] w-[42px] flex-none place-items-center rounded-[12px] border"
        >
          <Icon name={note.pinned ? 'push_pin' : 'sticky_note_2'} size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-muted">
            {t('entity.note')}
          </div>
          <h3
            style={{ fontFamily: noteFontFamilyVar(note.font) }}
            className="break-words text-lg font-bold leading-tight text-ink"
          >
            {title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={note.pinned}
          aria-label={
            note.pinned
              ? t('notes.unpinAria', { title })
              : t('notes.pinAria', { title })
          }
          title={
            note.pinned
              ? t('notes.unpinAria', { title })
              : t('notes.pinAria', { title })
          }
          className={cn(
            'grid h-9 w-9 flex-none place-items-center rounded-xl border transition-colors',
            note.pinned
              ? 'border-ink bg-ink text-on-ink'
              : 'border-line-2 bg-app text-muted hover:bg-panel hover:text-ink',
          )}
        >
          <Icon name="push_pin" size={16} />
        </button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Chip variant="gray">
          <span
            aria-hidden="true"
            style={{ backgroundColor: vars.bg, borderColor: vars.border }}
            className="h-2.5 w-2.5 rounded-full border"
          />
          {t(`notes.colors.${note.color}`)}
        </Chip>
        {note.tag && <Chip variant="gray">{note.tag}</Chip>}
        {note.pinned && <Chip variant="lime">{t('notes.sectionPinned')}</Chip>}
      </div>

      <div
        style={{ backgroundColor: vars.bg, borderColor: vars.border }}
        className="rounded-2xl border p-4"
      >
        <FormattedNoteContent
          content={note.content}
          color={note.color}
          font={note.font}
          fontSize={note.fontSize}
          variant="preview"
          onToggleChecklistLine={onToggleChecklistLine}
        />
      </div>

      {note.updatedAt > 0 && (
        <p className="mt-3 text-xs text-faint">
          {t('notes.updatedLabel', {
            date: date(new Date(note.updatedAt).toISOString().slice(0, 10)),
          })}
        </p>
      )}
    </>
  );
}

/** Read-only detail dialog opened by clicking a list row. */
export function PreviewModal() {
  const { preview, closePreview, openForm, openNoteEditor, openImage } = useUi();
  const { state } = usePlan();
  const { gotoContact } = useNav();
  const { taskForm, vendorForm, shoppingForm, seserahanForm, guestForm } = useForms();
  const {
    deleteTask,
    deleteVendor,
    deleteShopping,
    deleteSeserahan,
    deleteGuest,
    deleteNote,
    toggleNotePin,
    toggleNoteChecklistItem,
    toggleSeserahanContent,
  } = usePlanActions();
  const { t } = useTranslation();
  const { money, date } = useFormat();

  if (!preview) return null;

  const editAndClose = (open: () => void) => {
    closePreview();
    open();
  };
  const deleteAndClose = (remove: () => void) => {
    closePreview();
    remove();
  };

  let body: ReactNode = null;
  let onEdit: () => void;
  let onDelete: () => void;

  if (preview.kind === 'task') {
    const task = state.tasks.find((x) => x.id === preview.id);
    if (!task) return null;
    body = <TaskDetail variant={preview.variant ?? 'preview'} task={task} />;
    onEdit = () => editAndClose(() => openForm(taskForm(task)));
    onDelete = () => deleteAndClose(() => deleteTask(task.id));
  } else if (preview.kind === 'vendor') {
    const v = state.vendors.find((x) => x.id === preview.id);
    if (!v) return null;
    const linked =
      (v.contactId && state.contacts.find((c) => c.id === v.contactId)) || null;
    body = (
      <VendorBody
        v={v}
        linkedName={linked ? linked.name : null}
        onContact={() => {
          if (v.contactId) {
            closePreview();
            gotoContact(v.contactId);
          }
        }}
        t={t}
        money={money}
      />
    );
    onEdit = () => editAndClose(() => openForm(vendorForm(v)));
    onDelete = () => deleteAndClose(() => deleteVendor(v.id));
  } else if (preview.kind === 'shopping') {
    const item = state.shopping.find((x) => x.id === preview.id);
    if (!item) return null;
    body = <ShoppingBody item={item} onViewImage={openImage} t={t} money={money} />;
    onEdit = () => editAndClose(() => openForm(shoppingForm(item)));
    onDelete = () => deleteAndClose(() => deleteShopping(item.id));
  } else if (preview.kind === 'guest') {
    const g = (state.guests ?? []).find((x) => x.id === preview.id);
    if (!g) return null;
    const gSide = effectiveGuestSide(g);
    const sideLabel =
      gSide === 'p1'
        ? state.wedding.p1.trim() || t('guests.sideP1')
        : gSide === 'p2'
          ? state.wedding.p2.trim() || t('guests.sideP2')
          : t('guests.sideBoth');
    body = <GuestBody g={g} sideLabel={sideLabel} t={t} money={money} />;
    onEdit = () => editAndClose(() => openForm(guestForm(g)));
    onDelete = () => deleteAndClose(() => deleteGuest(g.id));
  } else if (preview.kind === 'note') {
    const note = (state.notes ?? []).find((x) => x.id === preview.id);
    if (!note) return null;
    body = (
      <NoteBody
        note={note}
        onTogglePin={() => toggleNotePin(note.id)}
        onToggleChecklistLine={(lineIndex) => toggleNoteChecklistItem(note.id, lineIndex)}
        t={t}
        date={date}
      />
    );
    onEdit = () => editAndClose(() => openNoteEditor(note.id));
    onDelete = () => deleteAndClose(() => deleteNote(note.id));
  } else {
    const item = state.seserahan.find((x) => x.id === preview.id);
    if (!item) return null;
    body = (
      <SeserahanBody
        item={item}
        onViewImage={openImage}
        onToggleContent={(contentId) => toggleSeserahanContent(item.id, contentId)}
        t={t}
        money={money}
      />
    );
    onEdit = () => editAndClose(() => openForm(seserahanForm(item)));
    onDelete = () => deleteAndClose(() => deleteSeserahan(item.id));
  }

  return (
    <ModalShell onClose={closePreview} ariaLabel={t('report.col.detail')}>
      <div className="p-6 max-[520px]:p-5">
        {body}
        <Footer onEdit={onEdit} onDelete={onDelete} t={t} />
      </div>
    </ModalShell>
  );
}
