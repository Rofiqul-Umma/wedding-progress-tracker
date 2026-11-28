import { useTranslation } from 'react-i18next';
import { ModalShell } from './ModalShell';
import { Button } from './Button';
import { Icon } from './Icon';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'lime';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const { t } = useTranslation();

  if (!open) return null;

  return (
    <ModalShell onClose={onCancel} size="md" labelledBy="confirm-title">
      <div className="p-6 max-[520px]:p-5">
        <div className="flex items-start gap-3.5">
          <span
            className={`grid h-10 w-10 flex-none place-items-center rounded-xl ${
              variant === 'danger'
                ? 'bg-bad-soft text-bad'
                : 'bg-warn-soft text-warn'
            }`}
          >
            <Icon name={variant === 'danger' ? 'delete_forever' : 'help_outline'} size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-title" className="text-lg font-bold leading-tight text-ink">
              {title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{message}</p>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2.5 border-t border-line pt-4 max-[360px]:flex-col-reverse">
          <Button
            variant="ghost"
            autoFocus
            onClick={onCancel}
            className="flex-1 sm:flex-none"
          >
            {cancelLabel || t('common.cancel')}
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            className="flex-1 sm:flex-none"
          >
            {confirmLabel || t('common.confirm')}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}
