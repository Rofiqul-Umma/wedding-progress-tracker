import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalShell } from './ModalShell';
import { ConfirmModal } from './ConfirmModal';
import { Button } from './Button';
import { FormField } from '@presentation/components/forms/FormField';
import { useToast } from '@presentation/hooks/useToast';
import type {
  FormChecks,
  FormDescriptor,
  FormValues,
} from '@presentation/components/forms/types';

interface ModalProps {
  form: FormDescriptor;
  onClose: () => void;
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
  const [[initValues, initChecks], setInitial] = useState(() => initialState(form));
  const [values, setValues] = useState<FormValues>(initValues);
  const [checks, setChecks] = useState<FormChecks>(initChecks);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Reset when a different descriptor is opened without unmounting.
  useEffect(() => {
    const [v, c] = initialState(form);
    setInitial([v, c]);
    setValues(v);
    setChecks(c);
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

  function submit() {
    const res = form.submit(values, checks);
    if (res !== true) {
      toast(res || t('toast.checkForm'));
      return;
    }
    onClose();
    toast(t('toast.saved'));
  }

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
        <div
          className="grid grid-cols-1 gap-3.5 px-6 pb-2 pt-4 sm:grid-cols-2 max-[560px]:px-4"
          onKeyDown={(e) => {
            const target = e.target as HTMLInputElement;
            const isTextLikeInput =
              target.tagName === 'INPUT' &&
              target.type !== 'checkbox' &&
              target.type !== 'radio' &&
              target.type !== 'file' &&
              target.type !== 'button';
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && isTextLikeInput) {
              e.preventDefault();
              submit();
            }
          }}
        >
          {form.fields
            .filter((f) => !f.showWhen || f.showWhen(values, checks))
            .map((f) => (
              <FormField
                key={f.name}
                field={f}
                value={values[f.name] ?? ''}
                values={values}
                checked={checks[f.name] ?? false}
                onValue={(name, val) => setValues((s) => ({ ...s, [name]: val }))}
                onCheck={(name, val) => setChecks((s) => ({ ...s, [name]: val }))}
              />
            ))}
        </div>
        <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2.5 border-t border-transparent bg-app/95 px-6 pb-[22px] pt-3.5 backdrop-blur-xs max-[560px]:border-line max-[560px]:px-4 max-[560px]:pb-[calc(1rem+var(--sa-bottom))]">
          {form.onDelete && (
            <Button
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
          <Button variant="ghost" onClick={handleRequestClose} className="max-[560px]:flex-1">
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={submit} className="max-[560px]:flex-1">
            {t('common.save')}
          </Button>
        </div>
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
