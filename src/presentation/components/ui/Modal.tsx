import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalShell } from './ModalShell';
import { ConfirmModal } from './ConfirmModal';
import { Button } from './Button';
import { FormField } from '@presentation/components/forms/FormField';
import { useToast } from '@presentation/hooks/useToast';
import type {
  Field,
  FormChecks,
  FormDescriptor,
  FormValues,
} from '@presentation/components/forms/types';

interface ModalProps {
  form: FormDescriptor;
  onClose: () => void;
}

interface FieldGroup {
  fieldset?: string;
  legend?: string;
  fields: Field[];
}

function groupFields(fields: Field[]): FieldGroup[] {
  const groups: FieldGroup[] = [];
  for (const field of fields) {
    const last = groups[groups.length - 1];
    if (field.fieldset && last?.fieldset === field.fieldset) {
      last.fields.push(field);
    } else {
      groups.push({
        fieldset: field.fieldset,
        legend: field.fieldsetLegend,
        fields: [field],
      });
    }
  }
  return groups;
}

function initialState(form: FormDescriptor): [FormValues, FormChecks] {
  const values: FormValues = {};
  const checks: FormChecks = {};
  for (const f of form.fields) {
    if (f.type === 'checkbox') checks[f.name] = Boolean(f.value);
    else values[f.name] = f.value == null ? '' : String(f.value);
  }
  return [values, checks];
}

/** Renders the active FormDescriptor as a modal dialog. */
export function Modal({ form, onClose }: ModalProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [[initValues, initChecks], setInitial] = useState(() => initialState(form));
  const [values, setValues] = useState<FormValues>(initValues);
  const [checks, setChecks] = useState<FormChecks>(initChecks);
  const [submitted, setSubmitted] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Reset when a different descriptor is opened without unmounting.
  useEffect(() => {
    const [v, c] = initialState(form);
    setInitial([v, c]);
    setValues(v);
    setChecks(c);
    setSubmitted(false);
    setShowDiscardConfirm(false);
  }, [form]);

  const isDirty = useMemo(() => {
    for (const key of Object.keys(initValues)) {
      if ((values[key] ?? '') !== (initValues[key] ?? '')) return true;
    }
    for (const key of Object.keys(initChecks)) {
      if (Boolean(checks[key]) !== Boolean(initChecks[key])) return true;
    }
    return false;
  }, [initValues, initChecks, values, checks]);

  function handleRequestClose() {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const res = form.submit(values, checks);
    if (res !== true) {
      toast(res || t('toast.checkForm'));
      window.requestAnimationFrame(() => {
        const invalidEl = formRef.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"], :invalid',
        );
        invalidEl?.focus();
      });
      return;
    }
    onClose();
    toast(t('toast.saved'));
  }

  const visibleFields = form.fields.filter(
    (f) => !f.showWhen || f.showWhen(values, checks),
  );
  const groups = groupFields(visibleFields);

  const renderField = (f: Field) => (
    <FormField
      key={f.name}
      field={f}
      value={values[f.name] ?? ''}
      values={values}
      checked={checks[f.name] ?? false}
      submitted={submitted}
      onValue={(name, val) => setValues((s) => ({ ...s, [name]: val }))}
      onCheck={(name, val) => setChecks((s) => ({ ...s, [name]: val }))}
    />
  );

  return (
    <>
      <ModalShell
        onClose={handleRequestClose}
        labelledBy="modal-title"
        backDismissActive={!showDiscardConfirm}
      >
        <div className="px-6 pb-1 pt-[22px] max-[560px]:px-4 max-[560px]:pt-3.5">
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-lime-ink">
            {form.eyebrow}
          </div>
          <h3 id="modal-title" className="mt-[5px] text-[22px] font-bold tracking-tight max-[560px]:text-xl">
            {form.title}
          </h3>
        </div>
        <form
          ref={formRef}
          noValidate
          aria-labelledby="modal-title"
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.nativeEvent.isComposing) {
              e.preventDefault();
            }
          }}
        >
          <div className="grid grid-cols-1 gap-3.5 px-6 pb-2 pt-4 sm:grid-cols-2 max-[560px]:px-4">
            {groups.map((grp, idx) =>
              grp.fieldset ? (
                <fieldset
                  key={`fs-${grp.fieldset}-${idx}`}
                  className="col-span-full grid grid-cols-1 gap-3.5 rounded-xl border border-line bg-panel/40 p-3.5 sm:grid-cols-2"
                >
                  {grp.legend && (
                    <legend className="px-1 text-xs font-bold uppercase tracking-wide text-muted">
                      {grp.legend}
                    </legend>
                  )}
                  {grp.fields.map(renderField)}
                </fieldset>
              ) : (
                grp.fields.map(renderField)
              ),
            )}
          </div>
          <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2.5 border-t border-transparent bg-app/95 px-6 pb-[22px] pt-3.5 backdrop-blur-xs max-[560px]:border-line max-[560px]:px-4 max-[560px]:pb-[calc(1rem+var(--sa-bottom))]">
            {form.onDelete && (
              <Button
                type="button"
                variant="dangerGhost"
                icon="delete"
                onClick={() => {
                  form.onDelete?.();
                  onClose();
                }}
                aria-label={t('common.delete')}
                className="mr-auto max-[560px]:px-3"
              >
                <span className="max-[420px]:hidden">{t('common.delete')}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={handleRequestClose}
              className="max-[560px]:flex-1"
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="primary" className="max-[560px]:flex-1">
              {t('common.save')}
            </Button>
          </div>
        </form>
      </ModalShell>

      <ConfirmModal
        open={showDiscardConfirm}
        title={t('common.confirmDiscardTitle')}
        message={t('common.confirmDiscardDesc')}
        confirmLabel={t('common.discard')}
        cancelLabel={t('common.cancel')}
        variant="danger"
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </>
  );
}
