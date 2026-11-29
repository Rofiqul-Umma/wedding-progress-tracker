import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Button } from '@presentation/components/ui/Button';
import { Select } from '@presentation/components/ui/Select';
import { CONTROL, LABEL } from '@presentation/components/forms/FormField';
import { useFieldValidation } from '@presentation/hooks/useFieldValidation';
import {
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '@application/use-cases/authValidation';
import type { UserRole } from '@domain/entities/user';
import type { CreateManagedUserInput } from '@domain/repositories/UserManagementRepository';

interface UserFormModalProps {
  onClose: () => void;
  onCreate: (input: CreateManagedUserInput) => Promise<void>;
}

export function UserFormModal({ onClose, onCreate }: UserFormModalProps) {
  const { t } = useTranslation();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [sendResetEmail, setSendResetEmail] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nameErr = validateDisplayName(displayName);
  const nameMsg =
    nameErr === 'required'
      ? t('auth.validation.displayNameRequired')
      : nameErr === 'tooShort'
        ? t('auth.validation.displayNameTooShort')
        : nameErr === 'tooLong'
          ? t('auth.validation.displayNameTooLong')
          : null;
  const nameVal = useFieldValidation({
    errorId: 'admin-create-name-err',
    customError: nameMsg,
  });

  const emailErr = validateEmail(email);
  const emailMsg =
    emailErr === 'required'
      ? t('auth.validation.emailRequired')
      : emailErr === 'invalid'
        ? t('auth.validation.emailInvalid')
        : null;
  const emailVal = useFieldValidation({
    hintId: 'admin-create-email-hint',
    errorId: 'admin-create-email-err',
    customError: emailMsg,
  });

  const pwErr = sendResetEmail ? null : validatePassword(password);
  const pwMsg =
    pwErr === 'required'
      ? t('auth.validation.passwordRequired')
      : pwErr === 'tooShort'
        ? t('auth.validation.passwordTooShort')
        : pwErr === 'tooLong'
          ? t('auth.validation.passwordTooLong')
          : null;
  const pwVal = useFieldValidation({
    hintId: 'admin-create-pw-rules',
    errorId: 'admin-create-pw-err',
    customError: pwMsg,
  });

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitError(null);
    nameVal.markSubmitted();
    emailVal.markSubmitted();
    if (!sendResetEmail) pwVal.markSubmitted();

    if (nameErr || emailErr || (!sendResetEmail && pwErr)) {
      return;
    }

    setBusy(true);
    try {
      await onCreate({
        displayName: displayName.trim(),
        email: email.trim(),
        role,
        sendResetEmail,
        ...(sendResetEmail ? {} : { password }),
      });
      onClose();
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      setSubmitError(
        code === 'email_exists'
          ? t('account.error.emailExists')
          : t('admin.toast.actionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell onClose={onClose} size="md" labelledBy="admin-user-modal-title">
      <div className="px-6 pb-1 pt-[22px] max-[560px]:px-4 max-[560px]:pt-3.5">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-lime-ink">
          {t('admin.form.eyebrow')}
        </div>
        <h3
          id="admin-user-modal-title"
          className="mt-[5px] text-[22px] font-bold tracking-tight max-[560px]:text-xl"
        >
          {t('admin.form.title')}
        </h3>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="grid gap-4 px-6 pb-5 pt-4 max-[560px]:px-4">
        <div className="mwg-field grid gap-1">
          <label htmlFor="admin-create-name" className={LABEL}>
            {t('auth.fullName')}
          </label>
          <input
            {...nameVal.inputProps}
            id="admin-create-name"
            name="full-name"
            type="text"
            autoComplete="off"
            enterKeyHint="next"
            required
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              nameVal.inputProps.onChange(e);
            }}
            className={`${CONTROL} ${nameVal.inputProps.className}`}
          />
          {nameVal.showInvalid && nameMsg && (
            <div id="admin-create-name-err" className="mwg-error-msg">
              {nameMsg}
            </div>
          )}
        </div>

        <div className="mwg-field grid gap-1">
          <label htmlFor="admin-create-email" className={LABEL}>
            {t('auth.email')}
          </label>
          <span id="admin-create-email-hint" className="text-[11px] text-faint">
            {t('auth.emailHint')}
          </span>
          <input
            {...emailVal.inputProps}
            id="admin-create-email"
            name="email"
            type="email"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              emailVal.inputProps.onChange(e);
            }}
            className={`${CONTROL} ${emailVal.inputProps.className}`}
          />
          {emailVal.showInvalid && emailMsg && (
            <div id="admin-create-email-err" className="mwg-error-msg">
              {emailMsg}
            </div>
          )}
        </div>

        <div className="grid gap-1">
          <label htmlFor="admin-create-role" className={LABEL}>
            {t('admin.form.roleLabel')}
          </label>
          <Select
            id="admin-create-role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value === 'admin' ? 'admin' : 'user')}
          >
            <option value="user">{t('admin.roles.user')}</option>
            <option value="admin">{t('admin.roles.admin')}</option>
          </Select>
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel/35 p-3 text-xs font-medium text-ink">
          <input
            type="checkbox"
            checked={sendResetEmail}
            onChange={(e) => setSendResetEmail(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-ink"
          />
          <span>{t('admin.form.sendResetToggle')}</span>
        </label>

        {!sendResetEmail && (
          <div className="mwg-field grid gap-1">
            <label htmlFor="admin-create-password" className={LABEL}>
              {t('admin.form.tempPassword')}
            </label>
            <span id="admin-create-pw-rules" className="mwg-rules text-[11px] text-faint">
              {t('auth.passwordRules')}
            </span>
            <div className="flex gap-1.5">
              <input
                {...pwVal.inputProps}
                id="admin-create-password"
                name="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                enterKeyHint="done"
                minLength={8}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  pwVal.inputProps.onChange(e);
                }}
                className={`${CONTROL} min-w-0 flex-1 ${pwVal.inputProps.className}`}
              />
              <Button
                type="button"
                variant="default"
                icon={showPassword ? 'visibility_off' : 'visibility'}
                aria-pressed={showPassword}
                aria-label={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                onClick={() => setShowPassword((v) => !v)}
                className="flex-none px-3"
              />
            </div>
            {pwVal.showInvalid && pwMsg && (
              <div id="admin-create-pw-err" className="mwg-error-msg">
                {pwMsg}
              </div>
            )}
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-bad/25 bg-bad-soft px-3 py-2 text-xs font-medium text-bad"
          >
            {submitError}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="lime" icon="person_add" disabled={busy}>
            {t(busy ? 'admin.form.creating' : 'admin.form.createSubmit')}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
