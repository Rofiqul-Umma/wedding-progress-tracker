import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@presentation/lib/cn';
import { Icon } from '@presentation/components/ui/Icon';
import { Button } from '@presentation/components/ui/Button';
import { BrandLockup } from '@presentation/components/ui/BrandLockup';
import { Tabs } from '@presentation/components/ui/Tabs';
import { CONTROL } from '@presentation/components/forms/FormField';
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
import couplePlanning from './assets/couple-planning.webp';
import './AuthPage.css';

type AuthMode = 'signIn' | 'register';
const LABEL = 'text-sm font-bold text-ink';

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
  const [resetError, setResetError] = useState<string | null>(null);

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
  const alternateLang = currentLang === 'en' ? 'id' : 'en';
  const confirmedRegistration = mode === 'register' ? registeredResult : null;
  const view = forgotMode
    ? 'forgot'
    : confirmedRegistration
      ? confirmedRegistration.status === 'active' ? 'registeredActive' : 'registeredPending'
      : mode;
  const titleKey = `auth.${view}Title` as const;
  const subtitleKey = `auth.${view}Subtitle` as const;
  const subtitleOptions = { email: confirmedRegistration?.email };

  function toggleLang() {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, lang: alternateLang },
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
    setResetError(null);
    setResetSent(false);
    const err = validateEmail(resetEmail);
    if (err) {
      setResetError(t(err === 'required' ? 'auth.validation.emailRequired' : 'auth.validation.emailInvalid'));
      return;
    }
    setResetBusy(true);
    try {
      await account.sendPasswordReset(resetEmail.trim());
      setResetSent(true);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code.includes('user-not-found')) {
        // Avoid email enumeration on missing accounts.
        setResetSent(true);
      } else {
        const mapped = mapAuthErrorCode(err);
        setResetError(t(`account.error.${mapped}`));
      }
    } finally {
      setResetBusy(false);
    }
  }

  const signInForm = (
    <form onSubmit={(e) => void handleSignInSubmit(e)} noValidate className="grid gap-4">
      <div className="mwg-field grid gap-1.5">
        <label htmlFor="signin-email" className={LABEL}>
          {t('auth.email')}
        </label>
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
        <span id="signin-email-hint" className="text-xs text-muted">
          {t('auth.emailHint')}
        </span>
        {signInEmailVal.showInvalid && signInEmailMsg && (
          <div id="signin-email-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {signInEmailMsg}
          </div>
        )}
      </div>

      <div className="mwg-field grid gap-1.5">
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
            className="text-right text-xs font-bold text-lime-ink underline-offset-4 hover:underline"
          >
            {t('auth.forgotLink')}
          </button>
        </div>
        <div className="auth-password-control">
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
            className={`${CONTROL} ${signInPwVal.inputProps.className}`}
          />
          <Button
            type="button"
            variant="ghost"
            icon={showSignInPw ? 'visibility_off' : 'visibility'}
            aria-pressed={showSignInPw}
            aria-label={t(showSignInPw ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setShowSignInPw((v) => !v)}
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
        disabled={isSigningIn}
        className="auth-submit"
      >
        {t(isSigningIn ? 'auth.signingInSubmit' : 'auth.signInSubmit')}
      </Button>
    </form>
  );

  const registerView = registeredResult ? (
    <Button
      type="button"
      variant="lime"
      onClick={() => {
        setSignInEmail(registeredResult.email);
        setRegisteredResult(null);
        setMode('signIn');
      }}
      className="auth-submit"
    >
      {t('auth.backToSignIn')}
    </Button>
  ) : (
    <form onSubmit={(e) => void handleRegisterSubmit(e)} noValidate className="grid gap-4">
      <div className="mwg-field grid gap-1.5">
        <label htmlFor="reg-full-name" className={LABEL}>
          {t('auth.fullName')}
        </label>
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
        <span id="reg-name-hint" className="text-xs text-muted">
          {t('auth.fullNameHint')}
        </span>
        {regNameVal.showInvalid && regNameMsg && (
          <div id="reg-name-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {regNameMsg}
          </div>
        )}
      </div>

      <div className="mwg-field grid gap-1.5">
        <label htmlFor="reg-email" className={LABEL}>
          {t('auth.email')}
        </label>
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
        <span id="reg-email-hint" className="text-xs text-muted">
          {t('auth.emailHint')}
        </span>
        {regEmailVal.showInvalid && regEmailMsg && (
          <div id="reg-email-err" className="mwg-error-msg">
            <span role="img" aria-label={t('auth.validation.errorPrefix')}>
              !
            </span>{' '}
            {regEmailMsg}
          </div>
        )}
      </div>

      <div className="mwg-field grid gap-1.5">
        <label htmlFor="reg-password" className={LABEL}>
          {t('auth.password')}
        </label>
        <div className="auth-password-control">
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
            className={`${CONTROL} ${regPwVal.inputProps.className}`}
          />
          <Button
            type="button"
            variant="ghost"
            icon={showRegPw ? 'visibility_off' : 'visibility'}
            aria-pressed={showRegPw}
            aria-label={t(showRegPw ? 'auth.hidePassword' : 'auth.showPassword')}
            onClick={() => setShowRegPw((v) => !v)}
          />
        </div>
        <span id="reg-pw-rules" className="mwg-rules text-xs text-muted">
          {t('auth.passwordRules')}
        </span>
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
        disabled={regSubmitting}
        className="auth-submit"
      >
        {t(regSubmitting ? 'auth.registeringSubmit' : 'auth.registerSubmit')}
      </Button>
    </form>
  );

  return (
    <main className="auth-page" aria-labelledby="auth-title">
      <header className="auth-header">
        <div className="auth-brand">
          <BrandLockup variant="prominent" />
        </div>
        <div className="auth-preferences">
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

      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-content">
          <div className="auth-intro">
            <h1
              id="auth-title"
              className="auth-copy"
              data-alternate-copy={t(titleKey, { lng: alternateLang })}
            >
              <span>{t(titleKey, { lng: currentLang })}</span>
            </h1>
            <p
              className="auth-copy"
              data-alternate-copy={t(subtitleKey, { ...subtitleOptions, lng: alternateLang })}
            >
              <span>{t(subtitleKey, { ...subtitleOptions, lng: currentLang })}</span>
            </p>
          </div>

          {hasRoomInvite && (
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-lime-soft/50 px-3 py-2.5 text-sm font-semibold text-lime-ink">
              <Icon name="link" size={16} className="mt-0.5 flex-none" />
              <span>{t('auth.roomInviteBanner')}</span>
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={(e) => void handleForgotSubmit(e)} noValidate className="grid gap-4">
              <div className="grid gap-1.5">
                <label htmlFor="reset-email" className={LABEL}>
                  {t('auth.email')}
                </label>
                <input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="done"
                  required
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetError) setResetError(null);
                  }}
                  aria-invalid={resetError ? 'true' : 'false'}
                  className={cn(CONTROL, resetError && 'user-invalid-fallback')}
                  aria-describedby={resetError ? 'reset-email-hint reset-email-err' : 'reset-email-hint'}
                />
                <span id="reset-email-hint" className="text-xs text-muted">
                  {t('auth.emailHint')}
                </span>
                {resetError && (
                  <p id="reset-email-err" role="alert" className="text-xs font-medium text-bad">
                    {resetError}
                  </p>
                )}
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
                  disabled={resetBusy}
                  className="auth-submit"
                >
                  {t(resetBusy ? 'auth.sendingReset' : 'auth.resetSubmit')}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => setForgotMode(false)}
                  className="auth-submit"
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
      </section>

      <div className="auth-story">
        <p
          className="auth-copy"
          data-alternate-copy={t('auth.storyHeadline', { lng: alternateLang })}
        >
          <span>{t('auth.storyHeadline', { lng: currentLang })}</span>
        </p>
        <div className="auth-illustration" aria-hidden="true">
          <div className="auth-illustration-frame">
            <img src={couplePlanning} alt="" width={777} height={690} />
          </div>
        </div>
      </div>
    </main>
  );
}
