import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Field, FormValues } from './types';
import { Icon } from '@presentation/components/ui/Icon';
import { Select } from '@presentation/components/ui/Select';
import { NoteFormatToolbar } from '@presentation/components/notes/NoteFormatToolbar';
import { FormattedNoteContent } from '@presentation/components/notes/FormattedNoteContent';
import { runNoteEditorShortcut } from '@presentation/lib/noteEditorShortcuts';
import type { TextSelectionState } from '@domain/services/noteFormat';
import {
  FileTooLargeError,
  isImageAttachment,
  parseAttachment,
  readFileAttachment,
  readImageCompressed,
  serializeAttachment,
} from '@presentation/lib/attachments';
import { parseContentsDraft, serializeContents } from '@presentation/lib/checklist';
import {
  lineItemsSum,
  parseLineItemsDraft,
  serializeLineItems,
} from '@presentation/lib/lineItems';
import { uid } from '@application/use-cases/id';
import { ICON_GROUPS, itemIcon } from '@domain/value-objects/icons';
import type { SeserahanContent, VendorItem } from '@domain/entities/types';
import { useFormat } from '@presentation/hooks/useFormat';
import { cn } from '@presentation/lib/cn';

interface FormFieldProps {
  field: Field;
  value: string;
  /** All live form values, for fields that read a sibling (see `autoFrom`). */
  values: FormValues;
  checked: boolean;
  submitted?: boolean;
  onValue: (name: string, value: string) => void;
  onCheck: (name: string, checked: boolean) => void;
}

export const CONTROL =
  'w-full min-w-0 max-w-full rounded-xl border border-line-2 bg-panel px-[13px] py-[11px] text-[16px] sm:text-[14.5px] text-ink transition-colors focus:border-ink focus:bg-app focus:outline-none focus:ring-[3px] focus:ring-ink/10';
export const LABEL = 'text-[12.5px] font-bold text-muted';

const ATTACH_BTN =
  'inline-flex items-center gap-1.5 rounded-xl border border-line-2 bg-panel px-3 py-2 text-[13px] font-bold text-ink transition-colors hover:bg-app';

export function FormField({
  field,
  value,
  values,
  checked,
  submitted = false,
  onValue,
  onCheck,
}: FormFieldProps) {
  const type = field.type ?? 'text';
  const [touched, setTouched] = useState(false);

  if (type === 'richtext') {
    return <RichTextField field={field} value={value} onValue={onValue} />;
  }

  if (type === 'checkbox') {
    return (
      <label
        htmlFor={`f-${field.name}`}
        className={cn(
          'mwg-checkbox-label flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-muted',
          !field.half && 'col-span-full',
        )}
      >
        <input
          id={`f-${field.name}`}
          type="checkbox"
          name={field.name}
          checked={checked}
          aria-expanded={field.controls ? checked : undefined}
          aria-controls={field.controls && checked ? field.controls : undefined}
          onChange={(e) => onCheck(field.name, e.target.checked)}
          className="h-[18px] w-[18px] flex-none"
        />
        <span>{field.label}</span>
      </label>
    );
  }

  const hasConstraints = Boolean(field.required || field.min !== undefined);
  const isNumberInvalid =
    type === 'number' &&
    field.min !== undefined &&
    value.trim() !== '' &&
    (!Number.isFinite(Number(value)) || Number(value) < field.min);
  const isRequiredInvalid = Boolean(field.required && !value.trim());
  const isInvalid = (touched || submitted) && (isRequiredInvalid || isNumberInvalid);

  return (
    <div className={cn('grid min-w-0 gap-1.5', !field.half && 'col-span-full')}>
      <label htmlFor={`f-${field.name}`} className={LABEL}>
        {field.label}
      </label>
      {type === 'select' ? (
        <Select
          id={`f-${field.name}`}
          name={field.name}
          value={value}
          onChange={(e) => onValue(field.name, e.target.value)}
          options={field.options}
        />
      ) : type === 'textarea' ? (
        <textarea
          id={`f-${field.name}`}
          name={field.name}
          value={value}
          placeholder={field.placeholder}
          onChange={(e) => onValue(field.name, e.target.value)}
          className={cn(CONTROL, 'min-h-[74px] resize-y')}
        />
      ) : type === 'image' ? (
        <ImageField field={field} value={value} onValue={onValue} />
      ) : type === 'file' ? (
        <FileField field={field} value={value} onValue={onValue} />
      ) : type === 'checklist' ? (
        <ChecklistField field={field} value={value} onValue={onValue} />
      ) : type === 'lineitems' ? (
        <LineItemsField field={field} value={value} onValue={onValue} />
      ) : type === 'category' ? (
        <CategoryField field={field} value={value} onValue={onValue} />
      ) : type === 'icon' ? (
        <IconField
          field={field}
          value={value}
          category={field.autoFrom ? values[field.autoFrom] ?? '' : ''}
          onValue={onValue}
        />
      ) : (
        <input
          id={`f-${field.name}`}
          name={field.name}
          type={type === 'url' ? 'url' : type === 'tel' ? 'tel' : type}
          value={value}
          placeholder={field.placeholder}
          required={field.required}
          min={field.min}
          autoComplete={field.autoComplete}
          inputMode={type === 'number' ? 'decimal' : type === 'tel' ? 'tel' : undefined}
          step={type === 'number' ? 'any' : undefined}
          aria-invalid={hasConstraints ? (isInvalid ? 'true' : 'false') : undefined}
          onBlur={() => setTouched(true)}
          onChange={(e) => onValue(field.name, e.target.value)}
          className={cn(
            CONTROL,
            hasConstraints && 'mwg-input',
            isInvalid && 'user-invalid-fallback',
          )}
        />
      )}
    </div>
  );
}

interface SubFieldProps {
  field: Field;
  value: string;
  onValue: (name: string, value: string) => void;
}

/** Rich-text editor field reusing the Notes formatting toolbar, shortcuts, and preview. */
function RichTextField({ field, value, onValue }: SubFieldProps) {
  const { t } = useTranslation();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<'write' | 'preview'>('write');

  function applySelectionNext(next: TextSelectionState) {
    onValue(field.name, next.value);
    const el = textareaRef.current;
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange?.(next.selectionStart, next.selectionEnd);
      });
    }
  }

  return (
    <div className={cn('grid min-w-0 gap-1.5', !field.half && 'col-span-full')}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`f-${field.name}`} className={LABEL}>
          {field.label}
        </label>
        <div
          role="tablist"
          aria-label={`${t('notes.tabWrite')} / ${t('notes.tabPreview')}`}
          className="inline-flex rounded-lg border border-line-2 bg-panel p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'write'}
            onClick={() => setMode('write')}
            className={cn(
              'rounded-md px-2.5 py-0.5 text-[11px] font-bold transition-colors',
              mode === 'write' ? 'bg-app text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {t('notes.tabWrite')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'preview'}
            onClick={() => setMode('preview')}
            className={cn(
              'rounded-md px-2.5 py-0.5 text-[11px] font-bold transition-colors',
              mode === 'preview' ? 'bg-app text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {t('notes.tabPreview')}
          </button>
        </div>
      </div>

      {mode === 'write' ? (
        <div className="overflow-hidden rounded-xl border border-line-2 bg-panel focus-within:border-ink focus-within:bg-app focus-within:ring-[3px] focus-within:ring-ink/10">
          <NoteFormatToolbar
            textareaRef={textareaRef}
            value={value}
            onChange={(next) => onValue(field.name, next)}
          />
          <textarea
            ref={textareaRef}
            id={`f-${field.name}`}
            name={field.name}
            value={value}
            placeholder={field.placeholder}
            rows={4}
            onChange={(e) => onValue(field.name, e.target.value)}
            onKeyDown={(e) => runNoteEditorShortcut(e, value, applySelectionNext)}
            className="mwg-note-textarea border-0 bg-transparent px-3.5 py-2.5 text-[16px] sm:text-sm leading-relaxed text-ink placeholder:text-faint focus:outline-none"
          />
        </div>
      ) : (
        <div
          role="tabpanel"
          className="min-h-[104px] rounded-xl border border-line-2 bg-panel/60 px-3.5 py-2.5"
        >
          {value.trim() ? (
            <FormattedNoteContent content={value} variant="preview" />
          ) : (
            <p className="text-sm text-faint">{t('notes.previewEmpty')}</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Image picker: stores the (compressed) image as a data URL string. */
function ImageField({ field, value, onValue }: SubFieldProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const dataUrl = await readImageCompressed(file);
      onValue(field.name, dataUrl);
    } catch {
      setError(t('forms.common.readFail'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-3">
        {value && (
          <img
            src={value}
            alt=""
            className="h-14 w-14 flex-none rounded-xl border border-line-2 object-cover"
          />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={ATTACH_BTN} onClick={() => inputRef.current?.click()}>
            <Icon name={value ? 'image' : 'add_photo_alternate'} size={17} />
            {busy ? t('forms.common.working') : value ? t('forms.common.replaceImage') : t('forms.common.addImage')}
          </button>
          {value && (
            <button
              type="button"
              className={cn(ATTACH_BTN, 'text-bad')}
              onClick={() => onValue(field.name, '')}
            >
              <Icon name="close" size={17} />
              {t('forms.common.remove')}
            </button>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={pick} />
      </div>
      {error && (
        <span className="text-xs font-medium text-bad" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/**
 * Repeatable name + quantity rows, stored as a serialized list. Stateless like
 * the pickers above: it parses `value` on every render and writes the whole
 * list back on each edit, so the form modal remains the single source of truth.
 */
function ChecklistField({ field, value, onValue }: SubFieldProps) {
  const { t } = useTranslation();
  const rows = parseContentsDraft(value);

  const write = (next: SeserahanContent[]) => onValue(field.name, serializeContents(next));
  const patch = (id: string, changes: Partial<SeserahanContent>) =>
    write(rows.map((r) => (r.id === id ? { ...r, ...changes } : r)));

  return (
    <div className="grid gap-2">
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-2">
          {/* `CONTROL` carries `w-full`, which overrides `flex-1` and wraps the
              row onto three lines — so each input gets its own sized flex box. */}
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={row.name}
              placeholder={t('forms.seserahan.contentsNamePh')}
              aria-label={t('forms.seserahan.contentsName')}
              onChange={(e) => patch(row.id, { name: e.target.value })}
              className={CONTROL}
            />
          </div>
          <div className="w-[74px] flex-none max-[380px]:w-[62px]">
            <input
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={row.qty}
              aria-label={t('forms.seserahan.contentsQty')}
              onChange={(e) =>
                patch(row.id, { qty: Math.max(1, Math.round(+e.target.value) || 1) })
              }
              className={cn(CONTROL, 'px-2 text-center')}
            />
          </div>
          <button
            type="button"
            aria-label={t('forms.seserahan.contentsRemove', { name: row.name })}
            title={t('forms.common.remove')}
            onClick={() => write(rows.filter((r) => r.id !== row.id))}
            className="grid h-[42px] w-[42px] flex-none place-items-center rounded-xl border border-line-2 bg-panel text-muted transition-colors hover:bg-bad-soft hover:text-bad"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      ))}
      <div>
        <button
          type="button"
          className={ATTACH_BTN}
          onClick={() => write([...rows, { id: uid(), name: '', qty: 1, done: false }])}
        >
          <Icon name="add" size={17} />
          {t('forms.seserahan.contentsAdd')}
        </button>
      </div>
    </div>
  );
}

/**
 * Repeatable name + quantity + unit-price rows for a vendor quote, stored as a
 * serialized list. Stateless like `ChecklistField`: it parses `value` on every
 * render and writes the whole list back on each edit. The running total below
 * the rows is what makes the hidden Cost field self-explanatory.
 */
function LineItemsField({ field, value, onValue }: SubFieldProps) {
  const { t } = useTranslation();
  const { money } = useFormat();
  const rows = parseLineItemsDraft(value);

  const write = (next: VendorItem[]) => onValue(field.name, serializeLineItems(next));
  const patch = (id: string, changes: Partial<VendorItem>) =>
    write(rows.map((r) => (r.id === id ? { ...r, ...changes } : r)));

  return (
    <div className="grid gap-2">
      {rows.map((row) => (
        // The name takes a full row of its own on narrow screens rather than
        // squeezing the two numeric fields off the edge.
        <div key={row.id} className="flex flex-wrap items-center gap-2">
          {/* `CONTROL` carries `w-full`, which overrides `flex-1` on the same
              element — so each input gets its own sized flex box. */}
          <div className="min-w-0 flex-[1_1_100%] sm:flex-1">
            <input
              type="text"
              value={row.name}
              placeholder={t('forms.vendor.itemsNamePh')}
              aria-label={t('forms.vendor.itemsName')}
              onChange={(e) => patch(row.id, { name: e.target.value })}
              className={CONTROL}
            />
          </div>
          <div className="w-[62px] flex-none">
            <input
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={row.qty}
              aria-label={t('forms.vendor.itemsQty')}
              onChange={(e) =>
                patch(row.id, { qty: Math.max(1, Math.round(+e.target.value) || 1) })
              }
              className={cn(CONTROL, 'px-2 text-center')}
            />
          </div>
          <div className="min-w-0 flex-1 sm:w-[104px] sm:flex-none">
            <input
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={row.price}
              aria-label={t('forms.vendor.itemsPrice')}
              onChange={(e) => patch(row.id, { price: Math.max(0, +e.target.value || 0) })}
              className={cn(CONTROL, 'px-2 text-right')}
            />
          </div>
          <button
            type="button"
            aria-label={t('forms.vendor.itemsRemove', { name: row.name })}
            title={t('forms.common.remove')}
            onClick={() => write(rows.filter((r) => r.id !== row.id))}
            className="grid h-[42px] w-[42px] flex-none place-items-center rounded-xl border border-line-2 bg-panel text-muted transition-colors hover:bg-bad-soft hover:text-bad"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className={ATTACH_BTN}
          onClick={() => write([...rows, { id: uid(), name: '', qty: 1, price: 0 }])}
        >
          <Icon name="add" size={17} />
          {t('forms.vendor.itemsAdd')}
        </button>
        {rows.length > 0 && (
          <span className="text-[13px] font-bold tnum">
            {t('forms.vendor.itemsTotal', { amount: money(lineItemsSum(rows)) })}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * The current icon plus a button that reveals the picker. The grid stays
 * collapsed until asked for: it is ~60 tiles tall and would otherwise push the
 * rest of every form off the screen. The stored value is a plain Material
 * Symbols name, or '' for Auto — no serialization needed, so like the pickers
 * above it stays stateless apart from its own open/query state.
 */
function IconField({
  field,
  value,
  category,
  onValue,
}: SubFieldProps & { category: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const groups = ICON_GROUPS.map((group) => ({
    labelKey: group.labelKey,
    label: t(group.labelKey),
    // Underscores read as spaces so "local florist" finds `local_florist`, and
    // the translated group label is searchable too — the raw names are all
    // English, which is no help in Indonesian.
    names: group.names.filter(
      (name) =>
        !q ||
        name.replace(/_/g, ' ').includes(q) ||
        t(group.labelKey).toLowerCase().includes(q),
    ),
  })).filter((group) => group.names.length > 0);

  const tile = (
    name: string,
    selected: boolean,
    label: string,
    onClick: () => void,
  ) => (
    <button
      key={name}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      className={cn(
        'grid h-[42px] w-[42px] place-items-center rounded-xl border-2 transition-colors',
        selected
          ? 'border-lime bg-lime text-on-lime'
          : 'border-line-2 bg-panel text-muted hover:border-ink hover:text-ink',
      )}
    >
      <Icon name={name} size={20} />
    </button>
  );

  return (
    <div className="grid gap-2.5">
      {/* Collapsed: the icon as it stands today, and a way in. */}
      <div className="flex items-center gap-2.5">
        <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-xl border border-line-2 bg-panel text-ink">
          <Icon name={itemIcon(value, category)} size={20} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-muted">
          {value || t('forms.common.iconAuto')}
        </span>
        <button
          type="button"
          className={ATTACH_BTN}
          aria-expanded={open}
          onClick={() => {
            setOpen((o) => !o);
            setQuery('');
          }}
        >
          <Icon name={open ? 'close' : 'edit'} size={17} />
          {open ? t('forms.common.iconDone') : t('forms.common.iconChange')}
        </button>
      </div>

      {open && (
        <>
          <input
            id={`f-${field.name}`}
            type="search"
            value={query}
            placeholder={t('forms.common.iconSearch')}
            onChange={(e) => setQuery(e.target.value)}
            className={CONTROL}
          />
          {!q && (
            <div className="flex items-center gap-2.5">
              {tile(itemIcon('', category), !value, t('forms.common.iconAuto'), () =>
                onValue(field.name, ''),
              )}
              <span className="text-[12.5px] font-semibold text-muted">
                {t('forms.common.iconAuto')}
              </span>
            </div>
          )}
          {groups.map((group) => (
            <div key={group.labelKey} className="grid gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wide text-faint">
                {group.label}
              </span>
              <div className="flex flex-wrap gap-2">
                {group.names.map((name) =>
                  tile(name, value === name, t('forms.common.iconPick', { name }), () =>
                    onValue(field.name, name),
                  ),
                )}
              </div>
            </div>
          ))}
          {!groups.length && (
            <p className="text-[12.5px] text-faint">{t('forms.common.iconNoMatch')}</p>
          )}
        </>
      )}
    </div>
  );
}

/** Sentinel option value that swaps the dropdown for a free-text box. */
const CAT_NEW = '__evermore_new_cat__';

/**
 * Category picker: a dropdown of suggestions with an "add new" escape hatch.
 *
 * Categories are user data — they group the budget report, color the badges and
 * pick the default icon — so the suggestions can never be a closed set. Two
 * consequences shape this component: a value that is not among the options is
 * still offered (and selected) rather than silently dropped, and typing a new
 * one writes it through verbatim.
 */
function CategoryField({ field, value, onValue }: SubFieldProps) {
  const { t } = useTranslation();
  const [typing, setTyping] = useState(false);

  const options = field.options ?? [];
  // An existing value the list does not know about — a category from an older
  // plan, a hand-edited backup, or one the user added themselves.
  const custom = value && !options.some((o) => o.value === value) ? value : '';

  if (typing) {
    return (
      <div className="flex items-center gap-2">
        <input
          id={`f-${field.name}`}
          name={field.name}
          autoFocus
          value={value}
          placeholder={t('forms.common.catNewPh')}
          onChange={(e) => onValue(field.name, e.target.value)}
          className={CONTROL}
        />
        <button
          type="button"
          title={t('forms.common.catBack')}
          aria-label={t('forms.common.catBack')}
          className={cn(ATTACH_BTN, 'flex-none px-2.5')}
          onClick={() => setTyping(false)}
        >
          <Icon name="expand_more" size={17} />
        </button>
      </div>
    );
  }

  return (
    <Select
      id={`f-${field.name}`}
      name={field.name}
      value={value}
      onChange={(e) => {
        if (e.target.value === CAT_NEW) {
          // Start from blank so the placeholder shows, rather than making the
          // user clear the category they were replacing.
          onValue(field.name, '');
          setTyping(true);
        } else {
          onValue(field.name, e.target.value);
        }
      }}
    >
      <option value="">{t('forms.common.catNone')}</option>
      {custom && <option value={custom}>{custom}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      <option value={CAT_NEW}>{t('forms.common.catAddNew')}</option>
    </Select>
  );
}

/** Any-file picker: stores a serialized Attachment string. */
function FileField({ field, value, onValue }: SubFieldProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const att = parseAttachment(value);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const attachment = await readFileAttachment(file);
      onValue(field.name, serializeAttachment(attachment));
    } catch (err) {
      if (err instanceof FileTooLargeError) setError(t('forms.common.tooLarge'));
      else setError(t('forms.common.readFail'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {att && isImageAttachment(att) && (
          <img
            src={att.data}
            alt=""
            className="h-14 w-14 flex-none rounded-xl border border-line-2 object-cover"
          />
        )}
        <button type="button" className={ATTACH_BTN} onClick={() => inputRef.current?.click()}>
          <Icon name="attach_file" size={17} />
          {busy ? t('forms.common.working') : att ? t('forms.common.replaceFile') : t('forms.common.attachFile')}
        </button>
        {att && (
          <button
            type="button"
            className={cn(ATTACH_BTN, 'text-bad')}
            onClick={() => {
              setError('');
              onValue(field.name, '');
            }}
          >
            <Icon name="close" size={17} />
            {t('forms.common.remove')}
          </button>
        )}
      </div>
      {att && !isImageAttachment(att) && (
        <div className="flex items-center gap-1.5 truncate text-[12.5px] text-muted">
          <Icon name="description" size={15} />
          <span className="truncate">{att.name}</span>
        </div>
      )}
      {error && <p className="text-[12px] font-semibold text-bad">{error}</p>}
      <input ref={inputRef} type="file" hidden onChange={pick} />
    </div>
  );
}
