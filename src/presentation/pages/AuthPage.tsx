import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { Button } from '@presentation/components/ui/Button';
import { Tabs } from '@presentation/components/ui/Tabs';
import { CONTROL, LABEL } from '@presentation/components/forms/FormField';
import { useAccount } from '@presentation/state/AccountStore';
import { usePlan } from '@presentation/state/PlanStore';
import { useTheme } from '@presentation/state/ThemeStore';
import { useFieldValidation } from '@presentation/hooks/useFieldValidation';
import {
  mapAuthErrorCode,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateRegistrationInput,
} from '@application/use-cases/authValidation';
import type { UserStatus } from '@domain/entities/user';

type AuthMode = 'signIn' | 'register';

export function AuthPage() {
  const { t } = useTranslation();
  const account = useAccount();
  const { state, setState } = usePlan();
  const theme = useTheme();

  const [mode, setMode] = useState<AuthMode>('signIn');
  const [forgotMode, setForgotMode] = useState(false);

  // Sign-In state
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPw, setShowSignInPw] = useState(false);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [registeredResult, setRegisteredResult] = useState<{
    email: string;
    status: UserStatus;
  } | null>(null);

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Validation hooks (validate-after-interaction)
  const signInEmailError = validateEmail(signInEmail);
  const signInEmailMsg =
    signInEmailError === 'required'
      ? t('auth.validation.emailRequired')
      : signInEmailError === 'invalid'
        ? t('auth.validation.emailInvalid')
        : null;
  const signInEmailVal = useFieldValidation({
    hintId: 'signin-email-hint',
    errorId: 'signin-email-err',
    customError: signInEmailMsg,
  });

  const signInPwError = signInPassword ? null : t('auth.validation.passwordRequired');
  const signInPwVal = useFieldValidation({
    errorId: 'signin-pw-err',
    customError: signInPwError,
  });

  const regNameErr = validateDisplayName(regName);
  const regNameMsg =
    regNameErr === 'required'
      ? t('auth.validation.displayNameRequired')
      : regNameErr === 'tooShort'
        ? t('auth.validation.displayNameTooShort')
        : regNameErr === 'tooLong'
          ? t('auth.validation.displayNameTooLong')
          : null;
  const regNameVal = useFieldValidation({
    hintId: 'reg-name-hint',
    errorId: 'reg-name-err',
    customError: regNameMsg,
  });

  const regEmailErr = validateEmail(regEmail);
  const regEmailMsg =
    regEmailErr === 'required'
      ? t('auth.validation.emailRequired')
      : regEmailErr === 'invalid'
        ? t('auth.validation.emailInvalid')
        : null;
  const regEmailVal = useFieldValidation({
    hintId: 'reg-email-hint',
    errorId: 'reg-email-err',
    customError: regEmailMsg,
  });

  const regPwErr = validatePassword(regPassword);
  const regPwMsg =
    regPwErr === 'required'
      ? t('auth.validation.passwordRequired')
      : regPwErr === 'tooShort'
        ? t('auth.validation.passwordTooShort')
        : regPwErr === 'tooLong'
          ? t('auth.validation.passwordTooLong')
          : null;
  const regPwVal = useFieldValidation({
    hintId: 'reg-pw-rules',
    errorId: 'reg-pw-err',
    customError: regPwMsg,
  });

  const hasRoomInvite =
    typeof window !== 'undefined' &&
    Boolean(new URLSearchParams(window.location.search).get('room'));

  const isSigningIn = account.status === 'signingIn';
  const currentLang = state.settings.lang;

  function toggleLang() {
    const next = currentLang === 'en' ? 'id' : 'en';
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, lang: next },
    }));
  }

  function cycleTheme() {
    const next = theme.resolved === 'dark' ? 'light' : 'dark';
    theme.setMode(next);
  }

  async function handleSignInSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    signInEmailVal.markSubmitted();
    signInPwVal.markSubmitted();
    if (signInEmailError || !signInPassword) {
      if (signInEmailError) signInEmailVal.inputRef.current?.focus();
      else signInPwVal.inputRef.current?.focus();
      return;
    }
    await account.signIn(signInEmail, signInPassword, state);
  }

  async function handleRegisterSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRegError(null);
    regNameVal.markSubmitted();
    regEmailVal.markSubmitted();
    regPwVal.markSubmitted();

    const check = validateRegistrationInput({
      displayName: regName,
      email: regEmail,
      password: regPassword,
    });
    if (!check.valid) {
      if (check.errors.displayName) regNameVal.inputRef.current?.focus();
      else if (check.errors.email) regEmailVal.inputRef.current?.focus();
      else regPwVal.inputRef.current?.focus();
      return;
    }

    setRegSubmitting(true);
    try {
      const res = await account.register(regName.trim(), regEmail.trim(), regPassword);
      setRegisteredResult({ email: regEmail.trim(), status: res.status });
      setRegPassword('');
    } catch (err) {
      const mapped = mapAuthErrorCode(err);
      setRegError(t(`account.error.${mapped}`));
    } finally {
      setRegSubmitting(false);
    }
  }

  async function handleForgotSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (validateEmail(resetEmail)) return;
    setResetBusy(true);
    try {
      await account.sendPasswordReset(resetEmail).catch(() => {});
      setResetSent(true);
    } finally {
      setResetBusy(false);
    }
  }

  const signInForm = (
    <form onSubmit={(e) => void handleSignInSubmit(e)} noValidate className="grid gap-4">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-ink">{t('auth.signInTitle')}</h2>
        <p className="mt-0.5 text-xs text-muted">{t('auth.signInSubtitle')}</p>
      </div>

      <div className="mwg-field grid gap-1">
        <label htmlFor="signin-email" className={LABEL}>
          {t('auth.email')}
        </label>
        <span id="signin-email-hint" className="text-[11px] text-faint">
          {t('auth.emailHint')}
        </span>
        <input
          {...signInEmailVal.inputProps}
          id="signin-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          required
          value={signInEmail}
          onChange={(e) => {
            setSignInEmail(e.target.value);
            signInEmailVal.inputProps.onChange(e);
          }}
          className={`${CONTROL} ${signInEmailVal.inputProps.className}`}
        />
        {signInEmailVal.showInvalid && signInEmailMsg && (
          <div id="signin-email-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {signInEmailMsg}
          </div>
        )}
      </div>

      <div className="mwg-field grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="signin-password" className={LABEL}>
            {t('auth.password')}
          </label>
          <button
            type="button"
            onClick={() => {
              setForgotMode(true);
              setResetSent(false);
              setResetEmail(signInEmail);
            }}
            className="text-xs font-semibold text-lime-ink hover:underline"
          >
            {t('auth.forgotLink')}
          </button>
        </div>
        <div className="flex gap-1.5">
          <input
            {...signInPwVal.inputProps}
            id="signin-password"
            name="password"
            type={showSignInPw ? 'text' : 'password'}
            autoComplete="current-password"
            enterKeyHint="done"
            required
            value={signInPassword}
            onChange={(e) => {
              setSignInPassword(e.target.value);
              signInPwVal.inputProps.onChange(e);
            }}
            className={`${CONTROL} min-w-0 flex-1 ${signInPwVal.inputProps.className}`}
          />
          <Button
            type="button"
            variant="default"
            icon={showSignInPw ? 'visibility_off' : 'visibility'}
            aria-pressed={showSignInPw}
            aria-label={t(showSignInPw ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setShowSignInPw((v) => !v)}
            className="flex-none px-3"
          />
        </div>
        {signInPwVal.showInvalid && signInPwError && (
          <div id="signin-pw-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {signInPwError}
          </div>
        )}
      </div>

      {account.error && (
        <div
          role="alert"
          className="rounded-xl border border-bad/25 bg-bad-soft px-3 py-2.5 text-xs font-medium text-bad"
        >
          {t(`account.error.${account.error}`)}
        </div>
      )}

      <Button
        type="submit"
        variant="lime"
        icon="login"
        disabled={isSigningIn}
        className="w-full justify-center py-2.5"
      >
        {t(isSigningIn ? 'auth.signingInSubmit' : 'auth.signInSubmit')}
      </Button>
    </form>
  );

  const registerView = registeredResult ? (
    <div className="grid gap-4 rounded-2xl border border-line bg-panel/35 p-4 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-lime-soft text-lime-ink">
        <Icon
          name={registeredResult.status === 'active' ? 'check_circle' : 'hourglass_top'}
          size={24}
        />
      </div>
      <div>
        <h2 className="text-lg font-bold text-ink">
          {t(
            registeredResult.status === 'active'
              ? 'auth.registeredActiveTitle'
              : 'auth.registeredPendingTitle',
          )}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          {t(
            registeredResult.status === 'active'
              ? 'auth.registeredActiveDesc'
              : 'auth.registeredPendingDesc',
            { email: registeredResult.email },
          )}
        </p>
      </div>
      <Button
        type="button"
        variant="primary"
        onClick={() => {
          setSignInEmail(registeredResult.email);
          setRegisteredResult(null);
          setMode('signIn');
        }}
        className="w-full justify-center"
      >
        {t('auth.backToSignIn')}
      </Button>
    </div>
  ) : (
    <form onSubmit={(e) => void handleRegisterSubmit(e)} noValidate className="grid gap-4">
      <div>
        <h2 className="text-lg font-bold tracking-tight text-ink">{t('auth.registerTitle')}</h2>
        <p className="mt-0.5 text-xs text-muted">{t('auth.registerSubtitle')}</p>
      </div>

      <div className="mwg-field grid gap-1">
        <label htmlFor="reg-full-name" className={LABEL}>
          {t('auth.fullName')}
        </label>
        <span id="reg-name-hint" className="text-[11px] text-faint">
          {t('auth.fullNameHint')}
        </span>
        <input
          {...regNameVal.inputProps}
          id="reg-full-name"
          name="full-name"
          type="text"
          autoComplete="name"
          enterKeyHint="next"
          minLength={2}
          maxLength={64}
          required
          value={regName}
          onChange={(e) => {
            setRegName(e.target.value);
            regNameVal.inputProps.onChange(e);
          }}
          className={`${CONTROL} ${regNameVal.inputProps.className}`}
        />
        {regNameVal.showInvalid && regNameMsg && (
          <div id="reg-name-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {regNameMsg}
          </div>
        )}
      </div>

      <div className="mwg-field grid gap-1">
        <label htmlFor="reg-email" className={LABEL}>
          {t('auth.email')}
        </label>
        <span id="reg-email-hint" className="text-[11px] text-faint">
          {t('auth.emailHint')}
        </span>
        <input
          {...regEmailVal.inputProps}
          id="reg-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          required
          value={regEmail}
          onChange={(e) => {
            setRegEmail(e.target.value);
            regEmailVal.inputProps.onChange(e);
          }}
          className={`${CONTROL} ${regEmailVal.inputProps.className}`}
        />
        {regEmailVal.showInvalid && regEmailMsg && (
          <div id="reg-email-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {regEmailMsg}
          </div>
        )}
      </div>

      <div className="mwg-field grid gap-1">
        <label htmlFor="reg-password" className={LABEL}>
          {t('auth.password')}
        </label>
        <span id="reg-pw-rules" className="mwg-rules text-[11px] text-faint">
          {t('auth.passwordRules')}
        </span>
        <div className="flex gap-1.5">
          <input
            {...regPwVal.inputProps}
            id="reg-password"
            name="new-password"
            type={showRegPw ? 'text' : 'password'}
            autoComplete="new-password"
            enterKeyHint="done"
            minLength={8}
            maxLength={128}
            required
            value={regPassword}
            onChange={(e) => {
              setRegPassword(e.target.value);
              regPwVal.inputProps.onChange(e);
            }}
            className={`${CONTROL} min-w-0 flex-1 ${regPwVal.inputProps.className}`}
          />
          <Button
            type="button"
            variant="default"
            icon={showRegPw ? 'visibility_off' : 'visibility'}
            aria-pressed={showRegPw}
            aria-label={t(showRegPw ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setShowRegPw((v) => !v)}
            className="flex-none px-3"
          />
        </div>
        {regPwVal.showInvalid && regPwMsg && (
          <div id="reg-pw-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {regPwMsg}
          </div>
        )}
      </div>

      {regError && (
        <div
          role="alert"
          className="rounded-xl border border-bad/25 bg-bad-soft px-3 py-2.5 text-xs font-medium text-bad"
        >
          {regError}
        </div>
      )}

      <Button
        type="submit"
        variant="lime"
        icon="person_add"
        disabled={regSubmitting}
        className="w-full justify-center py-2.5"
      >
        {t(regSubmitting ? 'auth.registeringSubmit' : 'auth.registerSubmit')}
      </Button>
    </form>
  );

  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg px-4 py-6 pt-[calc(1.5rem+var(--sa-top))] pb-[calc(1.5rem+var(--sa-bottom))]">
      <header className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-3">
        <div className="text-[20px] font-extrabold tracking-tight text-ink">
          EVER<b className="text-lime-ink">MORE</b>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            icon="public"
            onClick={toggleLang}
            aria-label={t('lang.label')}
          >
            {currentLang.toUpperCase()}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            icon={theme.resolved === 'dark' ? 'light_mode' : 'dark_mode'}
            onClick={cycleTheme}
            aria-label={t('settings.theme')}
          />
        </div>
      </header>

      <main className="mx-auto my-auto flex w-full max-w-[440px] flex-col gap-4 py-6">
        <div className="rounded-[20px] border border-line bg-app p-6 shadow-md max-[420px]:p-5">
          <div className="mb-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-lime-ink">
              {t('auth.tagline')}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">{t('auth.subtitle')}</p>
          </div>

          {hasRoomInvite && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-line bg-lime-soft/50 px-3 py-2.5 text-xs font-semibold text-lime-ink">
              <Icon name="link" size={16} className="mt-0.5 flex-none" />
              <span>{t('auth.roomInviteBanner')}</span>
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={(e) => void handleForgotSubmit(e)} className="grid gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-ink">
                  {t('auth.forgotTitle')}
                </h2>
                <p className="mt-0.5 text-xs text-muted">{t('auth.forgotSubtitle')}</p>
              </div>
              <div className="grid gap-1">
                <label htmlFor="reset-email" className={LABEL}>
                  {t('auth.email')}
                </label>
                <span className="text-[11px] text-faint">{t('auth.emailHint')}</span>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="done"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className={CONTROL}
                />
              </div>
              {resetSent && (
                <div
                  role="status"
                  className="rounded-xl border border-ok/30 bg-ok-soft px-3 py-2.5 text-xs font-medium text-ok"
                >
                  {t('auth.resetSent')}
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Button
                  type="submit"
                  variant="lime"
                  icon="mail"
                  disabled={resetBusy}
                  className="w-full justify-center"
                >
                  {t(resetBusy ? 'auth.sendingReset' : 'auth.resetSubmit')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setForgotMode(false)}
                  className="w-full justify-center"
                >
                  {t('auth.backToSignIn')}
                </Button>
              </div>
            </form>
          ) : (
            <Tabs
              ariaLabel={t('auth.tabsLabel')}
              value={mode}
              onChange={(next) => {
                setMode(next);
                setRegError(null);
              }}
              items={[
                { id: 'signIn', label: t('auth.tabSignIn'), content: signInForm },
                { id: 'register', label: t('auth.tabRegister'), content: registerView },
              ]}
            />
          )}
        </div>
      </main>
    </div>
  );
}
