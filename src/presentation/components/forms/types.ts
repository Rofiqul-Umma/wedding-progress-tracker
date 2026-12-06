export type FieldType =
  | 'text'
  | 'number'
  | 'date'
  | 'email'
  | 'tel'
  | 'textarea'
  | 'richtext'
  | 'select'
  | 'checkbox'
  | 'url'
  | 'image'
  | 'file'
  | 'checklist'
  | 'lineitems'
  | 'icon'
  /**
   * Like `select`, but with an "add new" escape hatch to free text. Categories
   * are user data, so the suggestions must never become a closed set.
   */
  | 'category';

export interface FieldOption {
  value: string;
  label: string;
}

export type FormValues = Record<string, string>;
export type FormChecks = Record<string, boolean>;

export interface Field {
  name: string;
  label: string;
  type?: FieldType;
  placeholder?: string;
  value?: string | number | boolean;
  options?: FieldOption[];
  /** Render at half width so two fields share a row. */
  half?: boolean;
  /** Semantic HTML constraint attributes. */
  required?: boolean;
  min?: number;
  autoComplete?: string;
  /** ID of a conditionally revealed control linked via `aria-controls` / `aria-expanded`. */
  controls?: string;
  /** Group consecutive fields into a semantic `<fieldset>` with `<legend>`. */
  fieldset?: string;
  fieldsetLegend?: string;
  /**
   * For `icon` fields: the name of the sibling field holding the category, so
   * the "Auto" tile can preview what that category currently resolves to as the
   * user types it.
   */
  autoFrom?: string;
  /**
   * Optional predicate over the live form values and checkboxes: when it returns false the
   * field is hidden (e.g. a down-payment amount that only applies to a certain
   * status). Fields without a predicate are always shown.
   */
  showWhen?: (values: FormValues, checks: FormChecks) => boolean;
}

export interface FormDescriptor {
  eyebrow: string;
  title: string;
  fields: Field[];
  /**
   * Perform the mutation. Return `true` on success (the modal closes and shows
   * a "Saved" toast) or an error message string (shown as a toast, modal stays
   * open).
   */
  submit: (values: FormValues, checks: FormChecks) => true | string;
  /** Optional delete handler when editing an existing item. */
  onDelete?: () => void;
}
