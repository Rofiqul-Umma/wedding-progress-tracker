import { useTranslation } from 'react-i18next';
import { usePlan } from '@presentation/state/PlanStore';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import type {
  FormDescriptor,
  Field,
  FieldOption,
} from '@presentation/components/forms/types';
import type {
  Vendor,
  BudgetItem,
  Task,
  SeserahanItem,
  ShoppingItem,
  Contact,
  Guest,
} from '@domain/entities/types';
import {
  VENDOR_STATUSES,
  SES_ORDER,
  SHOP_ORDER,
  RSVP_STATUSES,
  GUEST_SIDES,
  GUEST_INVITATION_TYPES,
  type GuestSide,
  type GuestInvitationType,
} from '@domain/value-objects/status';
import {
  BASE_CATEGORIES,
  categoryLabel,
  type CategoryKind,
} from '@domain/value-objects/categories';
import { TASK_STAGES, taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { addVendor, updateVendor } from '@application/use-cases/vendors';
import { addBudgetItem, updateBudgetItem } from '@application/use-cases/budget';
import { addTask, setTaskStage, updateTask } from '@application/use-cases/tasks';
import { addSeserahan, updateSeserahan } from '@application/use-cases/seserahan';
import { addShopping, updateShopping } from '@application/use-cases/shopping';
import { addContact, updateContact } from '@application/use-cases/contacts';
import { addGuest, updateGuest } from '@application/use-cases/guests';
import { nowTime } from '@infrastructure/format/date';
import { parseAttachment, serializeAttachment } from '@presentation/lib/attachments';
import { parseContents, serializeContents } from '@presentation/lib/checklist';
import { lineItemsSum, parseLineItems, serializeLineItems } from '@presentation/lib/lineItems';

const numOr = (v: string, fallback = 0): number => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Builders that turn an (optional) existing entity into a FormDescriptor whose
 * `submit` performs the add/update via the pure use cases. Returns `true` on
 * success or a localized error string when validation fails.
 */
export function useForms() {
  const { state, setState } = usePlan();
  const { deleteBudget, deleteContact, deleteGuest } = usePlanActions();
  const { t } = useTranslation();

  /**
   * Options for a category dropdown: the base list for this collection, plus
   * any category already used in the user's own plan, so a custom label added
   * last week is one click away instead of retyped. Sorted by what is shown,
   * which differs per language.
   */
  function catOptions(kind: CategoryKind, used: string[]): FieldOption[] {
    const values = new Set<string>(BASE_CATEGORIES[kind].map((c) => c.value));
    for (const u of used) {
      const v = u.trim();
      if (v) values.add(v);
    }
    return [...values]
      .map((value) => ({ value, label: categoryLabel(value, t) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  function vendorForm(v?: Vendor): FormDescriptor {
    const editing = !!v;
    const hasContacts = state.contacts.length > 0;
    const linked = !!(v?.contactId && state.contacts.some((c) => c.id === v.contactId));
    const fields: Field[] = [
      { name: 'name', label: t('forms.vendor.name'), value: v?.name, placeholder: t('forms.vendor.namePh') },
      { name: 'category', label: t('forms.vendor.category'), type: 'category', value: v?.category, options: catOptions('vendor', state.vendors.map((x) => x.category)), half: true },
      { name: 'icon', label: t('forms.vendor.icon'), type: 'icon', value: v?.icon ?? '', autoFrom: 'category' },
      {
        name: 'cost',
        label: t('forms.vendor.cost'),
        type: 'number',
        value: v?.cost,
        half: true,
        // An itemized vendor derives its cost from the lines below, so a manual
        // figure here could only contradict them.
        showWhen: (values) => parseLineItems(values.items).length === 0,
      },
      {
        name: 'items',
        label: t('forms.vendor.items'),
        type: 'lineitems',
        value: serializeLineItems(v?.items),
      },
      {
        name: 'status',
        label: t('forms.vendor.status'),
        type: 'select',
        value: v?.status ?? 'inquiry',
        options: VENDOR_STATUSES.map((s) => ({ value: s, label: t(`status.vendor.${s}`) })),
        half: true,
      },
      {
        name: 'deposit',
        label: t('forms.vendor.deposit'),
        type: 'number',
        value: v?.deposit,
        half: true,
        showWhen: (values) => values.status === 'deposit',
      },
    ];
    if (hasContacts) {
      fields.push({
        name: 'contactId',
        label: t('forms.vendor.linkedContact'),
        type: 'select',
        value: v?.contactId ?? '',
        options: [
          { value: '', label: t('common.none') },
          ...state.contacts.map((c) => ({ value: c.id, label: c.name })),
        ],
      });
    }
    fields.push(
      {
        name: 'contact',
        label: linked ? t('forms.vendor.contactPersonLinked') : t('forms.vendor.contactPerson'),
        value: v?.contact,
        placeholder: t('forms.vendor.contactPersonPh'),
      },
      { name: 'phone', label: t('forms.vendor.phone'), value: v?.phone, half: true },
      { name: 'social', label: t('forms.vendor.social'), type: 'url', value: v?.social, placeholder: t('forms.vendor.socialPh'), half: true },
      { name: 'notes', label: t('forms.vendor.notes'), type: 'textarea', value: v?.notes, placeholder: t('forms.vendor.notesPh') },
    );
    return {
      eyebrow: editing ? t('forms.vendor.editEyebrow') : t('forms.vendor.newEyebrow'),
      title: editing ? t('forms.vendor.updateTitle') : t('forms.vendor.addTitle'),
      fields,
      submit: (values) => {
        if (!values.name.trim()) return t('forms.vendor.errName');
        const status = values.status as Vendor['status'];
        const items = parseLineItems(values.items);
        const data: Omit<Vendor, 'id'> = {
          name: values.name,
          category: values.category,
          // Keep the stored cost truthful for raw readers: an itemized vendor
          // saves the sum of its lines, a flat one the hand-entered figure.
          cost: items.length ? lineItemsSum(items) : numOr(values.cost),
          items,
          status,
          icon: values.icon,
          // Only a down-payment vendor carries a deposit amount.
          deposit: status === 'deposit' ? numOr(values.deposit) : 0,
          contactId: hasContacts ? values.contactId : v?.contactId ?? '',
          contact: values.contact,
          phone: values.phone,
          social: values.social.trim(),
          notes: values.notes,
        };
        setState((s) => (v ? updateVendor(s, v.id, data) : addVendor(s, data)));
        return true;
      },
    };
  }

  function budgetForm(b?: BudgetItem): FormDescriptor {
    const editing = !!b;
    return {
      eyebrow: editing ? t('forms.budget.editEyebrow') : t('forms.budget.newEyebrow'),
      title: editing ? t('forms.budget.updateTitle') : t('forms.budget.addTitle'),
      fields: [
        { name: 'item', label: t('forms.budget.item'), value: b?.item, placeholder: t('forms.budget.itemPh') },
        { name: 'category', label: t('forms.budget.category'), type: 'category', value: b?.category, options: catOptions('budget', state.budget.map((x) => x.category)) },
        { name: 'estimated', label: t('forms.budget.estimated'), type: 'number', value: b?.estimated, half: true },
        { name: 'actual', label: t('forms.budget.actual'), type: 'number', value: b?.actual, half: true },
        { name: 'paid', label: t('forms.budget.paid'), type: 'checkbox', value: b?.paid ?? false },
      ],
      submit: (values, checks) => {
        if (!values.item.trim()) return t('forms.budget.errItem');
        const data: Omit<BudgetItem, 'id'> = {
          item: values.item,
          category: values.category,
          estimated: numOr(values.estimated),
          actual: numOr(values.actual),
          paid: !!checks.paid,
        };
        setState((s) => (b ? updateBudgetItem(s, b.id, data) : addBudgetItem(s, data)));
        return true;
      },
      onDelete: b ? () => deleteBudget(b.id) : undefined,
    };
  }

  function taskForm(task?: Task, initialStage?: TaskStage): FormDescriptor {
    const editing = !!task;
    const openingStage = task ? taskStage(task) : initialStage ?? 'todo';
    const newEyebrow = initialStage ? t(`tasks.stage.${initialStage}`) : t('forms.task.newEyebrow');
    return {
      eyebrow: editing ? t('forms.task.editEyebrow') : newEyebrow,
      title: editing ? t('forms.task.updateTitle') : t('forms.task.addTitle'),
      fields: [
        { name: 'title', label: t('forms.task.title'), value: task?.title, placeholder: t('forms.task.titlePh') },
        {
          name: 'description',
          label: t('tasks.description'),
          type: 'richtext',
          value: task?.description,
          placeholder: t('forms.task.descriptionPh'),
        },
        { name: 'due', label: t('forms.task.due'), type: 'date', value: task?.due, half: true },
        { name: 'cat', label: t('forms.task.cat'), type: 'category', value: task?.cat, options: catOptions('task', state.tasks.map((x) => x.cat)), half: true },
        {
          name: 'stage', label: t('tasks.status'), type: 'select', value: openingStage,
          options: TASK_STAGES.map((stage) => ({ value: stage, label: t(`tasks.stage.${stage}`) })),
        },
        { name: 'icon', label: t('forms.task.icon'), type: 'icon', value: task?.icon ?? '', autoFrom: 'cat' },
        { name: 'url', label: t('forms.task.url'), type: 'url', value: task?.url, placeholder: t('forms.task.urlPh') },
        { name: 'attachment', label: t('forms.task.attachment'), type: 'file', value: serializeAttachment(task?.attachment) },
      ],
      submit: (values) => {
        if (!values.title.trim()) return t('forms.task.errTitle');
        const data = {
          title: values.title,
          description: (values.description ?? '').trim(),
          due: values.due,
          cat: values.cat,
          icon: values.icon,
          url: values.url.trim(),
          attachment: parseAttachment(values.attachment),
        };
        const stage = TASK_STAGES.find((option) => option === values.stage) ?? openingStage;
        setState((s) => {
          if (!task) return addTask(s, data, nowTime(s.settings.lang), stage);
          const updated = updateTask(s, task.id, data);
          return stage === openingStage ? updated : setTaskStage(updated, task.id, stage);
        });
        return true;
      },
    };
  }

  function shoppingForm(i?: ShoppingItem): FormDescriptor {
    const editing = !!i;
    return {
      eyebrow: editing ? t('forms.shopping.editEyebrow') : t('forms.shopping.newEyebrow'),
      title: editing ? t('forms.shopping.updateTitle') : t('forms.shopping.addTitle'),
      fields: [
        { name: 'name', label: t('forms.shopping.name'), value: i?.name, placeholder: t('forms.shopping.namePh') },
        { name: 'category', label: t('forms.shopping.category'), type: 'category', value: i?.category, options: catOptions('shopping', state.shopping.map((x) => x.category)), half: true },
        { name: 'store', label: t('forms.shopping.store'), value: i?.store, placeholder: t('forms.shopping.storePh'), half: true },
        { name: 'icon', label: t('forms.shopping.icon'), type: 'icon', value: i?.icon ?? '', autoFrom: 'category' },
        { name: 'price', label: t('forms.shopping.price'), type: 'number', value: i?.price, min: 0, half: true },
        { name: 'qty', label: t('forms.shopping.qty'), type: 'number', value: i?.qty ?? 1, min: 1, half: true },
        {
          name: 'status',
          label: t('forms.shopping.status'),
          type: 'select',
          value: i?.status ?? 'toBuy',
          options: SHOP_ORDER.map((s) => ({ value: s, label: t(`status.shop.${s}`) })),
        },
        { name: 'url', label: t('forms.shopping.url'), type: 'url', value: i?.url, placeholder: t('forms.shopping.urlPh') },
        { name: 'image', label: t('forms.shopping.image'), type: 'image', value: i?.image },
        { name: 'notes', label: t('forms.shopping.notes'), type: 'textarea', value: i?.notes, placeholder: t('forms.shopping.notesPh') },
      ],
      submit: (values) => {
        if (!values.name.trim()) return t('forms.shopping.errName');
        const status = (SHOP_ORDER as readonly string[]).includes(values.status)
          ? (values.status as ShoppingItem['status'])
          : 'toBuy';
        const data: Omit<ShoppingItem, 'id'> = {
          name: values.name,
          category: values.category,
          store: values.store,
          price: Math.max(0, numOr(values.price)),
          qty: Math.max(1, Math.round(numOr(values.qty, 1))),
          status,
          icon: values.icon,
          url: values.url.trim(),
          image: values.image,
          notes: values.notes,
        };
        setState((s) => (i ? updateShopping(s, i.id, data) : addShopping(s, data)));
        return true;
      },
    };
  }

  function seserahanForm(i?: SeserahanItem): FormDescriptor {
    const editing = !!i;
    return {
      eyebrow: editing ? t('forms.seserahan.editEyebrow') : t('forms.seserahan.newEyebrow'),
      title: editing ? t('forms.seserahan.updateTitle') : t('forms.seserahan.addTitle'),
      fields: [
        { name: 'name', label: t('forms.seserahan.name'), value: i?.name, placeholder: t('forms.seserahan.namePh') },
        { name: 'category', label: t('forms.seserahan.category'), type: 'category', value: i?.category, options: catOptions('seserahan', state.seserahan.map((x) => x.category)), half: true },
        { name: 'qty', label: t('forms.seserahan.qty'), type: 'number', value: i?.qty ?? 1, half: true },
        { name: 'icon', label: t('forms.seserahan.icon'), type: 'icon', value: i?.icon ?? '', autoFrom: 'category' },
        {
          name: 'status',
          label: t('forms.seserahan.status'),
          type: 'select',
          value: i?.status ?? 'pending',
          options: SES_ORDER.map((s) => ({ value: s, label: t(`status.ses.${s}`) })),
          half: true,
          // A bundle's status is derived from its checklist, so offering the
          // select would invite setting a value the contents contradict.
          showWhen: (values) => parseContents(values.contents).length === 0,
        },
        {
          name: 'contents',
          label: t('forms.seserahan.contents'),
          type: 'checklist',
          value: serializeContents(i?.contents),
        },
        { name: 'cost', label: t('forms.seserahan.cost'), type: 'number', value: i?.cost, half: true },
        { name: 'url', label: t('forms.seserahan.url'), type: 'url', value: i?.url, placeholder: t('forms.seserahan.urlPh') },
        { name: 'image', label: t('forms.seserahan.image'), type: 'image', value: i?.image },
        { name: 'notes', label: t('forms.seserahan.notes'), type: 'textarea', value: i?.notes, placeholder: t('forms.seserahan.notesPh') },
      ],
      submit: (values) => {
        if (!values.name.trim()) return t('forms.seserahan.errName');
        const status = (SES_ORDER as readonly string[]).includes(values.status)
          ? (values.status as SeserahanItem['status'])
          : 'pending';
        const data: Omit<SeserahanItem, 'id'> = {
          name: values.name,
          category: values.category,
          qty: Math.max(1, Math.round(numOr(values.qty, 1))),
          cost: numOr(values.cost),
          status,
          icon: values.icon,
          contents: parseContents(values.contents),
          url: values.url.trim(),
          image: values.image,
          notes: values.notes,
        };
        setState((s) => (i ? updateSeserahan(s, i.id, data) : addSeserahan(s, data)));
        return true;
      },
    };
  }

  function contactForm(c?: Contact): FormDescriptor {
    const editing = !!c;
    return {
      eyebrow: editing ? t('forms.contact.editEyebrow') : t('forms.contact.newEyebrow'),
      title: editing ? t('forms.contact.updateTitle') : t('forms.contact.addTitle'),
      fields: [
        { name: 'name', label: t('forms.contact.name'), value: c?.name, placeholder: t('forms.contact.namePh'), half: true },
        { name: 'role', label: t('forms.contact.role'), value: c?.role, placeholder: t('forms.contact.rolePh'), half: true },
        { name: 'phone', label: t('forms.contact.phone'), value: c?.phone, half: true },
        { name: 'social', label: t('forms.contact.social'), type: 'url', value: c?.social, placeholder: t('forms.contact.socialPh'), half: true },
        { name: 'notes', label: t('forms.contact.notes'), type: 'textarea', value: c?.notes, placeholder: t('forms.contact.notesPh') },
      ],
      submit: (values) => {
        if (!values.name.trim()) return t('forms.contact.errName');
        const data: Omit<Contact, 'id'> = {
          name: values.name,
          role: values.role,
          phone: values.phone,
          social: values.social.trim(),
          notes: values.notes,
        };
        setState((s) => (c ? updateContact(s, c.id, data) : addContact(s, data)));
        return true;
      },
      onDelete: c ? () => deleteContact(c.id) : undefined,
    };
  }

  function guestForm(g?: Guest): FormDescriptor {
    const editing = !!g;
    const { currency } = state.settings;
    const p1Name = state.wedding.p1.trim();
    const p2Name = state.wedding.p2.trim();
    const sideOptions: FieldOption[] = [
      {
        value: 'p1',
        label: p1Name
          ? `${p1Name} (${t('guests.sideP1')})`
          : t('guests.sideP1'),
      },
      {
        value: 'p2',
        label: p2Name
          ? `${p2Name} (${t('guests.sideP2')})`
          : t('guests.sideP2'),
      },
      { value: 'both', label: t('guests.sideBoth') },
    ];
    return {
      eyebrow: editing ? t('forms.guest.editEyebrow') : t('forms.guest.newEyebrow'),
      title: editing ? t('forms.guest.updateTitle') : t('forms.guest.addTitle'),
      fields: [
        {
          name: 'name',
          label: t('forms.guest.name'),
          value: g?.name,
          placeholder: t('forms.guest.namePh'),
          required: true,
          autoComplete: 'name',
          half: true,
        },
        {
          name: 'side',
          label: t('forms.guest.side'),
          type: 'select',
          value: g ? (g.side ?? 'both') : 'p1',
          options: sideOptions,
          half: true,
        },
        {
          name: 'invitationType',
          label: t('forms.guest.invitationType'),
          type: 'select',
          value: g?.invitationType ?? 'digital',
          options: [
            { value: 'digital', label: t('guests.invDigital') },
            { value: 'physical', label: t('guests.invPhysical') },
          ],
          half: true,
        },
        {
          name: 'category',
          label: t('forms.guest.category'),
          type: 'category',
          value: g?.category,
          placeholder: t('forms.guest.categoryPh'),
          options: catOptions(
            'guest',
            (state.guests ?? []).map((x) => x.category),
          ),
          half: true,
        },
        {
          name: 'rsvp',
          label: t('forms.guest.rsvp'),
          type: 'select',
          value: g?.rsvp ?? 'declined',
          options: RSVP_STATUSES.map((s) => ({
            value: s,
            label: t(`status.rsvp.${s}`),
          })),
          half: true,
        },
        {
          name: 'pax',
          label: t('forms.guest.pax'),
          type: 'number',
          value: g?.pax ?? 1,
          min: 1,
          half: true,
        },
        {
          name: 'phone',
          label: t('forms.guest.phone'),
          type: 'tel',
          autoComplete: 'tel',
          value: g?.phone,
        },
        {
          name: 'notes',
          label: t('forms.guest.notes'),
          type: 'textarea',
          value: g?.notes,
          placeholder: t('forms.guest.notesPh'),
        },
        {
          name: 'recordCash',
          label: t('forms.guest.recordCash'),
          type: 'checkbox',
          value: (g?.cashAmount ?? 0) > 0,
          half: true,
          controls: 'f-cashAmount',
          fieldset: 'contributions',
          fieldsetLegend: t('forms.guest.contributionsSection'),
        },
        {
          name: 'recordTransfer',
          label: t('forms.guest.recordTransfer'),
          type: 'checkbox',
          value: (g?.transferAmount ?? 0) > 0,
          half: true,
          controls: 'f-transferAmount',
          fieldset: 'contributions',
          fieldsetLegend: t('forms.guest.contributionsSection'),
        },
        {
          name: 'recordGift',
          label: t('forms.guest.recordGift'),
          type: 'checkbox',
          value: Boolean(g?.giftDescription),
          controls: 'f-giftDescription',
          fieldset: 'contributions',
          fieldsetLegend: t('forms.guest.contributionsSection'),
        },
        {
          name: 'cashAmount',
          label: t('forms.guest.cashAmount', { currency }),
          type: 'number',
          value: g?.cashAmount || undefined,
          min: 0,
          half: true,
          fieldset: 'contributions',
          fieldsetLegend: t('forms.guest.contributionsSection'),
          showWhen: (_values, checks) => checks.recordCash,
        },
        {
          name: 'transferAmount',
          label: t('forms.guest.transferAmount', { currency }),
          type: 'number',
          value: g?.transferAmount || undefined,
          min: 0,
          half: true,
          fieldset: 'contributions',
          fieldsetLegend: t('forms.guest.contributionsSection'),
          showWhen: (_values, checks) => checks.recordTransfer,
        },
        {
          name: 'giftDescription',
          label: t('forms.guest.giftDescription'),
          placeholder: t('forms.guest.giftDescriptionPh'),
          value: g?.giftDescription,
          fieldset: 'contributions',
          fieldsetLegend: t('forms.guest.contributionsSection'),
          showWhen: (_values, checks) => checks.recordGift,
        },
      ],
      submit: (values, checks) => {
        if (!values.name.trim()) return t('forms.guest.errName');
        const cashAmount = checks.recordCash ? Number(values.cashAmount) : 0;
        const transferAmount = checks.recordTransfer ? Number(values.transferAmount) : 0;
        if ([cashAmount, transferAmount].some((amount) => !Number.isFinite(amount) || amount < 0)) {
          return t('forms.guest.errAmount');
        }
        const rsvp = RSVP_STATUSES.includes(values.rsvp as Guest['rsvp'])
          ? (values.rsvp as Guest['rsvp'])
          : 'declined';
        const side = GUEST_SIDES.includes(values.side as GuestSide)
          ? (values.side as GuestSide)
          : 'p1';
        const invitationType = GUEST_INVITATION_TYPES.includes(
          values.invitationType as GuestInvitationType,
        )
          ? (values.invitationType as GuestInvitationType)
          : 'digital';
        const data: Omit<Guest, 'id'> = {
          name: values.name.trim(),
          side,
          invitationType,
          category: values.category.trim(),
          rsvp,
          pax: Math.max(1, Math.round(numOr(values.pax, 1))),
          table: g?.table ?? '',
          phone: values.phone.trim(),
          dietary: g?.dietary ?? '',
          notes: values.notes.trim(),
          cashAmount,
          transferAmount,
          giftDescription: checks.recordGift ? values.giftDescription.trim() : '',
        };
        setState((s) => (g ? updateGuest(s, g.id, data) : addGuest(s, data)));
        return true;
      },
      onDelete: g ? () => deleteGuest(g.id) : undefined,
    };
  }

  return {
    vendorForm,
    budgetForm,
    taskForm,
    seserahanForm,
    shoppingForm,
    contactForm,
    guestForm,
  };
}
