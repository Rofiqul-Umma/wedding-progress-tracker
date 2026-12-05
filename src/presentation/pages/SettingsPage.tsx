import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmModal } from '@presentation/components/ui/ConfirmModal';
import { Button } from '@presentation/components/ui/Button';
import { Chip } from '@presentation/components/ui/Chip';
import { Icon } from '@presentation/components/ui/Icon';
import { Select } from '@presentation/components/ui/Select';
import { AvatarPicker } from '@presentation/components/AvatarPicker';
import { CONTROL, LABEL } from '@presentation/components/forms/FormField';
import { usePlan } from '@presentation/state/PlanStore';
import { useTheme } from '@presentation/state/ThemeStore';
import { useRoom } from '@presentation/state/RoomStore';
import { useAccount } from '@presentation/state/AccountStore';
import { usePush } from '@presentation/state/PushStore';
import { usePwaInstall } from '@presentation/state/PwaInstallStore';
import { useNav, useSearchMatch } from '@presentation/state/NavStore';
import { useToast } from '@presentation/hooks/useToast';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { saveSettings } from '@application/use-cases/settings';
import { validateChangePasswordInput } from '@application/use-cases/authValidation';
import { CURRENCIES } from '@infrastructure/format/money';
import { localeFor } from '@infrastructure/format/locale';
import { downloadBlob, planFileSlug } from '@presentation/lib/download';
import { serializePlan } from '@application/use-cases/data';
import type { Lang, PlanCollectionKey, PlanState } from '@domain/entities/types';
import { THEME_MODES, type ThemeMode } from '@domain/value-objects/theme';
import type { PlanBackupMeta } from '@infrastructure/persistence/PlanBackupRepository';
import { cn } from '@presentation/lib/cn';

const TRASH_ENTITY_KEY: Record<PlanCollectionKey, string> = {
  vendors: 'entity.vendor',
  budget: 'entity.expense',
  tasks: 'entity.task',
  seserahan: 'entity.seserahan',
  shopping: 'entity.shopping',
  contacts: 'entity.contact',
  guests: 'entity.guest',
  notes: 'entity.note',
};

const THEME_ICONS: Record<ThemeMode, string> = {
  light: 'light_mode',
  dark: 'dark_mode',
  system: 'settings',
};

interface SettingsDraft {
  currency: string;
  lang: Lang;
  p1: string;
  p2: string;
  date: string;
  budget: string;
  venue: string;
  avatar1: string;
  avatar2: string;
}

function snapshotFromState(state: PlanState): SettingsDraft {
  return {
    currency: state.settings.currency,
    lang: state.settings.lang,
    p1: state.wedding.p1,
    p2: state.wedding.p2,
    date: state.wedding.date,
    budget: state.wedding.budget ? String(state.wedding.budget) : '',
    venue: state.wedding.venue,
    avatar1: state.wedding.avatar1,
    avatar2: state.wedding.avatar2,
  };
}

function sameDraft(a: SettingsDraft, b: SettingsDraft): boolean {
  return (
    (a.currency || 'USD') === (b.currency || 'USD') &&
    a.lang === b.lang &&
    a.p1 === b.p1 &&
    a.p2 === b.p2 &&
    a.date === b.date &&
    (parseFloat(a.budget) || 0) === (parseFloat(b.budget) || 0) &&
    a.venue === b.venue &&
    a.avatar1 === b.avatar1 &&
    a.avatar2 === b.avatar2
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const { state, setState } = usePlan();
  const theme = useTheme();
  const room = useRoom();
  const account = useAccount();
  const push = usePush();
  const pwa = usePwaInstall();
  const { go } = useNav();
  const match = useSearchMatch();
  const toast = useToast();
  const {
    exportData,
    importData,
    loadSample,
    clearAll,
    restoreTrashItem,
    purgeTrashItem,
    clearTrash,
  } = usePlanActions();
  const fileRef = useRef<HTMLInputElement>(null);

  const headingIds = {
    wedding: useId(),
    preferences: useId(),
    account: useId(),
    room: useId(),
    data: useId(),
    password: useId(),
  };

  const [joinInput, setJoinInput] = useState('');
  const [leavingPrompt, setLeavingPrompt] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [avatarSlot, setAvatarSlot] = useState<1 | 2 | null>(null);
  const [confirmConfig, setConfirmConfig] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'lime';
    onConfirm: () => void;
  } | null>(null);

  const committed = snapshotFromState(state);
  const [syncedBase, setSyncedBase] = useState<SettingsDraft>(committed);
  const [draft, setDraft] = useState<SettingsDraft>(committed);

  const dirtyAgainstSynced = !sameDraft(draft, syncedBase);
  if (!sameDraft(committed, syncedBase)) {
    setSyncedBase(committed);
    if (!dirtyAgainstSynced) {
      setDraft(committed);
    }
  }

  const isDirty = !sameDraft(draft, committed);
  const trashItems = state.trash ?? [];
  const inRoom = room.enabled && room.status === 'connected';
  const locale = localeFor(state.settings.lang);
  const accountBusy =
    account.status === 'loading' ||
    account.status === 'signingIn' ||
    account.status === 'migrating';

  useEffect(() => {
    if (!inRoom) setLeavingPrompt(false);
  }, [inRoom]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const showWedding = match(
    [
      t('settings.weddingDetails'),
      t('settings.weddingDetailsSub'),
      t('settings.p1'),
      t('settings.p2'),
      t('settings.date'),
      t('settings.totalBudget'),
      t('settings.venue'),
      t('settings.avatars'),
      committed.p1,
      committed.p2,
      committed.venue,
    ].join(' '),
  );
  const showPreferences = match(
    [
      t('settings.preferences'),
      t('settings.preferencesSub'),
      t('lang.label'),
      t('lang.en'),
      t('lang.id'),
      t('settings.currency'),
      t('settings.theme'),
      t('notif.pushLabel'),
      t('settings.installLabel'),
      t('settings.installAction'),
    ].join(' '),
  );
  const showAccount =
    account.enabled &&
    match(
      [
        t('account.section'),
        t('account.note'),
        t('account.changePassword'),
        t('account.signOut'),
        account.user?.displayName ?? '',
        account.user?.email ?? '',
      ].join(' '),
    );
  const showRoom =
    room.enabled &&
    match(
      [
        t('room.section'),
        t('room.note'),
        t('room.create'),
        t('room.join'),
        t('room.copyLink'),
        t('room.saveToAccount'),
        t('room.leave'),
      ].join(' '),
    );
  const showData = match(
    [
      t('settings.yourData'),
      t('settings.export'),
      t('settings.import'),
      t('settings.clear'),
      t('settings.dangerZone'),
      t('trash.title'),
      t('account.backupTitle'),
    ].join(' '),
  );

  const nothingMatches =
    !showWedding && !showPreferences && !showAccount && !showRoom && !showData;

  function resetDraft() {
    setDraft(committed);
    setSyncedBase(committed);
  }

  function onSubmitSettings(e: React.FormEvent) {
    e.preventDefault();
    const numericBudget = parseFloat(draft.budget) || 0;
    const nextCurrency = draft.currency || 'USD';
    const nextDraft: SettingsDraft = {
      ...draft,
      currency: nextCurrency,
      budget: numericBudget ? String(numericBudget) : '',
    };
    setDraft(nextDraft);
    setSyncedBase(nextDraft);
    setState((s) =>
      saveSettings(s, {
        settings: { currency: nextCurrency, lang: draft.lang },
        wedding: {
          p1: draft.p1,
          p2: draft.p2,
          date: draft.date,
          venue: draft.venue,
          budget: numericBudget,
          avatar1: draft.avatar1,
          avatar2: draft.avatar2,
        },
      }),
    );
    toast(t('toast.settingsSaved', { lng: draft.lang }));
  }

  function onImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    importData(file, () => {
      go('dashboard');
    });
    e.target.value = '';
  }

  function onSample() {
    setConfirmConfig({
      open: true,
      title: t('settings.sample'),
      message: t(inRoom ? 'settings.confirmSampleRoom' : 'settings.confirmSample'),
      variant: 'lime',
      onConfirm: () => {
        loadSample();
        go('dashboard');
      },
    });
  }

  function onClear() {
    setConfirmConfig({
      open: true,
      title: t('settings.clear'),
      message: t(inRoom ? 'settings.confirmClearRoom' : 'settings.confirmClear'),
      variant: 'danger',
      onConfirm: () => {
        clearAll();
        go('dashboard');
      },
    });
  }

  function onCreateRoom() {
    const preferredName = account.user?.displayName || undefined;
    void room.createRoom(state, account.pause, preferredName).then((id) => {
      if (id && account.user) {
        void account.setActiveRoom(id);
      }
    });
  }

  async function onJoinRoom() {
    const raw = joinInput.trim();
    if (!raw) return;
    let id = raw;
    try {
      const url = new URL(raw);
      const param = url.searchParams.get('room')?.trim();
      if (!param) {
        toast(t('room.invalidLink'));
        return;
      }
      id = param;
    } catch {
      /* not a URL — treat as a bare id */
    }
    const preferredName = account.user?.displayName || undefined;
    const ok = await room.join(id, account.pause, preferredName);
    if (ok) {
      if (account.user) {
        void account.setActiveRoom(id);
      }
      setJoinInput('');
    }
  }

  async function onSaveToAccount() {
    const ok = await account.saveToCloud(state);
    if (ok) toast(t('room.savedToAccount'));
    else toast(t('room.saveFailed'));
  }

  function onLeaveRoom() {
    if (account.user) {
      setLeavingPrompt(true);
    } else {
      room.leave();
    }
  }

  async function onSaveAndLeaveRoom() {
    setLeavingBusy(true);
    try {
      const saved = await account.saveToCloud(state);
      if (!saved) {
        toast(t('room.saveFailed'));
        return;
      }
      await account.setActiveRoom(null);
      room.leave();
      setLeavingPrompt(false);
      toast(t('room.savedToAccount'));
    } finally {
      setLeavingBusy(false);
    }
  }

  async function onLeaveRoomWithoutSaving() {
    setLeavingBusy(true);
    try {
      if (account.user) {
        await account.setActiveRoom(null);
      }
      room.leave();
      setLeavingPrompt(false);
    } finally {
      setLeavingBusy(false);
    }
  }

  async function onUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    const check = validateChangePasswordInput({ currentPassword, newPassword });
    if (!check.valid) {
      if (check.errors.currentPassword) {
        setPasswordError(t('auth.validation.passwordRequired'));
      } else if (check.errors.newPassword === 'samePassword') {
        setPasswordError(t('account.error.samePassword'));
      } else if (check.errors.newPassword === 'tooShort') {
        setPasswordError(t('auth.validation.passwordTooShort'));
      } else if (check.errors.newPassword === 'tooLong') {
        setPasswordError(t('auth.validation.passwordTooLong'));
      } else {
        setPasswordError(t('auth.validation.passwordRequired'));
      }
      return;
    }
    setPasswordBusy(true);
    try {
      await account.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPasswordOpen(false);
      toast(t('account.passwordUpdated'));
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code.includes('wrong-password') || code.includes('invalid-credential')) {
        setPasswordError(t('account.error.wrongCurrentPassword'));
      } else if (code.includes('weak-password')) {
        setPasswordError(t('account.error.weakPassword'));
      } else {
        setPasswordError(t('account.error.generic'));
      }
    } finally {
      setPasswordBusy(false);
    }
  }

  async function onCopyLink() {
    if (await room.copyLink()) toast(t('room.linkCopied'));
  }

  function onRestoreBackup(backup: PlanBackupMeta) {
    setConfirmConfig({
      open: true,
      title: t('account.restore'),
      message: t('account.confirmRestore'),
      variant: 'lime',
      onConfirm: () => {
        const restored = account.restoreBackup(backup.key);
        if (!restored) {
          toast(t('account.restoreFailed'));
          return;
        }
        setState(restored);
        toast(t('account.restored'));
        go('dashboard');
      },
    });
  }

  function onDownloadBackup(backup: PlanBackupMeta) {
    const restored = account.restoreBackup(backup.key);
    if (!restored) {
      toast(t('account.restoreFailed'));
      return;
    }
    downloadBlob(
      serializePlan(restored),
      `evermore-safety-${planFileSlug(restored)}-${backup.createdAt}.json`,
      'application/json;charset=utf-8',
    );
    toast(t('account.downloaded'));
  }

  function onDeleteBackup(backup: PlanBackupMeta) {
    setConfirmConfig({
      open: true,
      title: t('account.deleteBackup'),
      message: t('account.confirmDeleteBackup'),
      confirmLabel: t('common.delete'),
      variant: 'danger',
      onConfirm: () => {
        account.deleteBackup?.(backup.key);
        toast(t('account.backupDeleted'));
      },
    });
  }

  return (
    <div className="settings-page flex flex-col gap-5 pb-4">
      {nothingMatches && (
        <section className="rounded-card border border-line bg-app p-8 text-center">
          <p className="text-sm text-muted">{t('settings.noSearchMatch')}</p>
        </section>
      )}

      {(showWedding || showPreferences) && (
        <form
          aria-label={t('settings.title')}
          onSubmit={onSubmitSettings}
          className="flex flex-col gap-5"
        >
          <div className="settings-grid">
            {showWedding && (
              <section
                aria-labelledby={headingIds.wedding}
                className={cn(
                  'rounded-card border border-line bg-app p-5 sm:p-6',
                  !showPreferences && 'lg:col-span-2',
                )}
              >
                <SectionHeader
                  id={headingIds.wedding}
                  icon="favorite"
                  title={t('settings.weddingDetails')}
                  subtitle={t('settings.weddingDetailsSub')}
                />

                <div className="mt-4 grid gap-4">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <SettingsInput
                      id="set-p1"
                      name="p1"
                      label={t('settings.p1')}
                      value={draft.p1}
                      onChange={(p1) => setDraft((d) => ({ ...d, p1 }))}
                    />
                    <SettingsInput
                      id="set-p2"
                      name="p2"
                      label={t('settings.p2')}
                      value={draft.p2}
                      onChange={(p2) => setDraft((d) => ({ ...d, p2 }))}
                    />
                    <SettingsInput
                      id="set-date"
                      name="date"
                      label={t('settings.date')}
                      type="date"
                      value={draft.date}
                      onChange={(date) => setDraft((d) => ({ ...d, date }))}
                    />
                    <SettingsInput
                      id="set-budget"
                      name="budget"
                      label={t('settings.totalBudget')}
                      type="number"
                      value={draft.budget}
                      onChange={(budget) => setDraft((d) => ({ ...d, budget }))}
                    />
                  </div>

                  <SettingsInput
                    id="set-venue"
                    name="venue"
                    label={t('settings.venue')}
                    value={draft.venue}
                    onChange={(venue) => setDraft((d) => ({ ...d, venue }))}
                    placeholder={t('settings.venuePh')}
                  />

                  <div className="grid gap-2">
                    <span className={LABEL}>{t('settings.avatars')}</span>
                    <div className="grid gap-2">
                      <AvatarPicker
                        label={draft.p1 || t('settings.p1')}
                        letter={(draft.p1 || 'A')[0]}
                        value={draft.avatar1}
                        onChange={(avatar1) => setDraft((d) => ({ ...d, avatar1 }))}
                        open={avatarSlot === 1}
                        onToggle={() => setAvatarSlot((s) => (s === 1 ? null : 1))}
                      />
                      <AvatarPicker
                        label={draft.p2 || t('settings.p2')}
                        letter={(draft.p2 || 'B')[0]}
                        value={draft.avatar2}
                        onChange={(avatar2) => setDraft((d) => ({ ...d, avatar2 }))}
                        open={avatarSlot === 2}
                        onToggle={() => setAvatarSlot((s) => (s === 2 ? null : 2))}
                      />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {showPreferences && (
              <section
                aria-labelledby={headingIds.preferences}
                className={cn(
                  'rounded-card border border-line bg-app p-5 sm:p-6',
                  !showWedding && 'lg:col-span-2',
                )}
              >
                <SectionHeader
                  id={headingIds.preferences}
                  icon="palette"
                  title={t('settings.preferences')}
                  subtitle={t('settings.preferencesSub')}
                />

                <div className="settings-card-body mt-4 grid gap-4">
                  <fieldset className="grid gap-2 border-0 p-0">
                    <legend className={LABEL}>{t('lang.label')}</legend>
                    <div className="settings-radio-grid-2">
                      {(['en', 'id'] as const).map((code) => (
                        <label key={code} className="settings-radio-pill">
                          <input
                            type="radio"
                            name="lang"
                            value={code}
                            checked={draft.lang === code}
                            onChange={() => setDraft((d) => ({ ...d, lang: code }))}
                            className="h-4 w-4 flex-none accent-[var(--color-ink)]"
                          />
                          <span className="min-w-0 flex-1 truncate">{t(`lang.${code}`)}</span>
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-faint">{t('lang.note')}</p>
                  </fieldset>

                  <fieldset className="grid gap-2 border-0 p-0">
                    <legend className={LABEL}>{t('settings.theme')}</legend>
                    <div className="settings-radio-grid-3">
                      {THEME_MODES.map((mode) => (
                        <label key={mode} className="settings-radio-pill">
                          <input
                            type="radio"
                            name="theme"
                            value={mode}
                            checked={theme.mode === mode}
                            onChange={() => theme.setMode(mode)}
                            className="h-4 w-4 flex-none accent-[var(--color-ink)]"
                          />
                          <Icon name={THEME_ICONS[mode]} size={16} />
                          <span className="min-w-0 flex-1 truncate">{t(`theme.${mode}`)}</span>
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-faint">{t('settings.themeNote')}</p>
                  </fieldset>

                  <div className="grid gap-1.5">
                    <label htmlFor="set-currency" className={LABEL}>
                      {t('settings.currency')}
                    </label>
                    <Select
                      id="set-currency"
                      name="currency"
                      value={draft.currency}
                      onChange={(e) => setDraft((d) => ({ ...d, currency: e.target.value }))}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                    <p className="text-xs text-faint">{t('settings.currencyNote')}</p>
                  </div>

                  {push.iosInstallRequired ? (
                    <div className="grid gap-1.5">
                      <span className={LABEL}>{t('notif.pushLabel')}</span>
                      <div className="flex items-start gap-2 rounded-[10px] border border-line bg-panel/35 p-3 text-xs text-muted">
                        <Icon name="upload" size={16} className="mt-0.5 flex-none text-lime-ink" />
                        <span>{t('notif.pushIosGuide')}</span>
                      </div>
                    </div>
                  ) : push.supported ? (
                    <div className="grid gap-1.5">
                      <span className={LABEL}>{t('notif.pushLabel')}</span>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-panel/35 px-3 py-2.5">
                        {push.status === 'denied' ? (
                          <span className="text-xs text-muted">{t('notif.pushDenied')}</span>
                        ) : push.status === 'enabled' ? (
                          <>
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-lime-ink">
                              <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                              {t('notif.pushActive')}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => void push.disable()}
                            >
                              {t('notif.pushDisable')}
                            </Button>
                          </>
                        ) : (
                          <>
                            <span className="text-xs text-muted">{t('notif.pushNote')}</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="lime"
                              icon="notifications"
                              disabled={push.status === 'enabling'}
                              onClick={() => void push.enable()}
                            >
                              {t(push.status === 'enabling' ? 'notif.pushEnabling' : 'notif.pushEnable')}
                            </Button>
                          </>
                        )}
                      </div>
                      {push.status === 'error' && (
                        <p className="text-xs text-bad">{t('notif.pushError')}</p>
                      )}
                    </div>
                  ) : null}

                  {(pwa.installed || pwa.canInstall) && (
                    <div className="grid gap-1.5">
                      <span className={LABEL}>{t('settings.installLabel')}</span>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-panel/35 px-3 py-2.5">
                        {pwa.installed ? (
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-lime-ink">
                            <span className="h-1.5 w-1.5 rounded-full bg-lime" />
                            {t('settings.installed')}
                          </span>
                        ) : (
                          <>
                            <span className="text-xs text-muted">{t('settings.installNote')}</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="lime"
                              icon="download"
                              disabled={pwa.prompting}
                              onClick={() => void pwa.install()}
                            >
                              {t(pwa.prompting ? 'settings.installPrompting' : 'settings.installAction')}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-card border bg-app/95 px-4 py-3 backdrop-blur-xs transition-shadow sm:px-5',
              isDirty
                ? 'sticky bottom-[max(0.5rem,var(--sa-bottom))] z-10 border-lime shadow-md'
                : 'border-line shadow-sm',
            )}
          >
            <div role="status" className="flex items-center gap-2 text-xs font-semibold">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  isDirty ? 'bg-warn' : 'bg-ok',
                )}
              />
              <span className={isDirty ? 'text-ink' : 'text-muted'}>
                {t(isDirty ? 'settings.unsavedChanges' : 'settings.allSaved')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!isDirty}
                onClick={resetDraft}
              >
                {t('common.discard')}
              </Button>
              <Button type="submit" variant="primary" size="sm">
                {t('settings.saveChanges')}
              </Button>
            </div>
          </div>
        </form>
      )}

      {(showAccount || showRoom) && (
        <div className="settings-grid">
          {showAccount && (
            <section
              aria-labelledby={headingIds.account}
              className="rounded-card border border-line bg-app p-5 sm:p-6"
            >
              <SectionHeader
                id={headingIds.account}
                icon="verified_user"
                title={t('account.section')}
                subtitle={t('account.note')}
              />

              <div className="mt-4 grid gap-3">
                {account.user ? (
                  <>
                    <div className="flex items-center gap-3 rounded-[12px] border border-line bg-panel/40 p-3">
                      <div className="grid h-10 w-10 flex-none place-items-center rounded-full bg-lime-soft text-sm font-extrabold text-lime-ink">
                        {(account.user.displayName || account.user.email || '?')[0]?.toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13.5px] font-bold">
                            {account.user.displayName || account.user.email}
                          </span>
                          <Chip variant={account.user.role === 'admin' ? 'lime' : 'gray'}>
                            {t(account.user.role === 'admin' ? 'account.roleAdmin' : 'account.roleUser')}
                          </Chip>
                        </div>
                        {account.user.displayName && (
                          <div className="break-all text-xs text-muted">{account.user.email}</div>
                        )}
                        <div
                          className={cn(
                            'mt-1 flex items-center gap-1.5 text-xs font-semibold',
                            account.status === 'error' ? 'text-bad' : 'text-lime-ink',
                          )}
                        >
                          <span
                            className={cn(
                              'h-1.5 w-1.5 flex-none rounded-full',
                              account.status === 'connected'
                                ? 'bg-lime'
                                : account.status === 'error'
                                  ? 'bg-bad'
                                  : 'bg-warn',
                            )}
                          />
                          {account.status === 'error'
                            ? t(`account.error.${account.error ?? 'generic'}`)
                            : t(
                                account.status === 'paused'
                                  ? 'account.paused'
                                  : account.status === 'migrating'
                                    ? 'account.migrating'
                                    : 'account.connected',
                              )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {account.status === 'error' && (
                        <Button
                          type="button"
                          size="sm"
                          icon="refresh"
                          onClick={() => void account.retry(state)}
                        >
                          {t('account.retry')}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        icon="key"
                        aria-expanded={passwordOpen}
                        aria-controls={headingIds.password}
                        onClick={() => {
                          setPasswordOpen((v) => !v);
                          setPasswordError(null);
                        }}
                      >
                        {t('account.changePassword')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="dangerGhost"
                        icon="logout"
                        disabled={inRoom || accountBusy}
                        onClick={() => void account.signOut()}
                      >
                        {t('account.signOut')}
                      </Button>
                    </div>

                    {passwordOpen && (
                      <form
                        id={headingIds.password}
                        method="post"
                        noValidate
                        aria-label={t('account.changePassword')}
                        onSubmit={(e) => void onUpdatePassword(e)}
                        className="grid gap-2.5 rounded-xl border border-line bg-panel/30 p-3.5"
                      >
                        <div className="grid gap-1">
                          <label htmlFor="settings-current-pw" className={LABEL}>
                            {t('account.currentPassword')}
                          </label>
                          <input
                            id="settings-current-pw"
                            name="current-password"
                            type="password"
                            autoComplete="current-password"
                            enterKeyHint="next"
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className={CONTROL}
                          />
                        </div>
                        <div className="grid gap-1">
                          <label htmlFor="settings-new-pw" className={LABEL}>
                            {t('account.newPassword')}
                          </label>
                          <span id="settings-pw-rules" className="text-[11px] text-faint">
                            {t('auth.passwordRules')}
                          </span>
                          <div className="flex gap-1.5">
                            <input
                              id="settings-new-pw"
                              name="new-password"
                              type={showNewPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              enterKeyHint="done"
                              minLength={8}
                              maxLength={128}
                              aria-describedby="settings-pw-rules"
                              required
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className={`${CONTROL} min-w-0 flex-1`}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              icon={showNewPassword ? 'visibility_off' : 'visibility'}
                              aria-pressed={showNewPassword}
                              aria-label={t(showNewPassword ? 'auth.hidePassword' : 'auth.showPassword')}
                              onClick={() => setShowNewPassword((v) => !v)}
                            />
                          </div>
                        </div>
                        {passwordError && (
                          <p className="text-xs font-medium text-bad" role="alert">
                            {passwordError}
                          </p>
                        )}
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCurrentPassword('');
                              setNewPassword('');
                              setShowNewPassword(false);
                              setPasswordError(null);
                              setPasswordOpen(false);
                            }}
                          >
                            {t('common.cancel')}
                          </Button>
                          <Button type="submit" size="sm" variant="primary" disabled={passwordBusy}>
                            {t(passwordBusy ? 'account.updatingPassword' : 'account.updatePassword')}
                          </Button>
                        </div>
                      </form>
                    )}

                    {inRoom && <p className="text-xs text-faint">{t('account.leaveBeforeSignOut')}</p>}
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-muted">
                    <span className="h-2 w-2 rounded-full bg-faint" />
                    {t('account.localOnly')}
                  </div>
                )}

                {account.error && (
                  <p className="rounded-[10px] border border-bad/25 bg-bad-soft px-3 py-2 text-xs text-bad">
                    {t(`account.error.${account.error}`)}
                  </p>
                )}
              </div>
            </section>
          )}

          {showRoom && (
            <section
              aria-labelledby={headingIds.room}
              className="rounded-card border border-line bg-app p-5 sm:p-6"
            >
              <SectionHeader
                id={headingIds.room}
                icon="group"
                title={t('room.section')}
                subtitle={t('room.note')}
              />

              <div className="mt-4 grid gap-3">
                {inRoom ? (
                  leavingPrompt ? (
                    <div className="grid gap-3 rounded-xl border border-line bg-panel/35 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-warn-soft text-warn">
                          <Icon name="warning" size={18} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-bold text-ink">
                            {t('room.confirmLeaveSaveTitle')}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {t('room.confirmLeaveSaveDesc')}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="lime"
                          icon="cloud_upload"
                          disabled={leavingBusy}
                          onClick={() => void onSaveAndLeaveRoom()}
                        >
                          {t('room.saveAndLeave')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="dangerGhost"
                          icon="logout"
                          disabled={leavingBusy}
                          onClick={() => void onLeaveRoomWithoutSaving()}
                        >
                          {t('room.leaveWithoutSaving')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={leavingBusy}
                          onClick={() => setLeavingPrompt(false)}
                        >
                          {t('common.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-ink">
                        <span className="inline-block h-2 w-2 rounded-full bg-lime" />
                        {t('room.status.connected')}
                        <span className="text-faint">·</span>
                        <span className="text-muted">
                          {t('room.peers', { count: room.peers.length })}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" icon="link" onClick={onCopyLink}>
                          {t('room.copyLink')}
                        </Button>
                        {account.user && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            icon="cloud_upload"
                            onClick={() => void onSaveToAccount()}
                          >
                            {t('room.saveToAccount')}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="dangerGhost"
                          icon="logout"
                          onClick={() => void onLeaveRoom()}
                        >
                          {t('room.leave')}
                        </Button>
                      </div>
                    </>
                  )
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="lime"
                        icon="group_add"
                        onClick={onCreateRoom}
                        disabled={room.status === 'connecting'}
                      >
                        {t('room.create')}
                      </Button>
                    </div>
                    <form
                      aria-label={t('room.join')}
                      onSubmit={(e) => {
                        e.preventDefault();
                        onJoinRoom();
                      }}
                      className="flex flex-col gap-2 sm:flex-row sm:items-end"
                    >
                      <div className="grid min-w-0 flex-1 gap-1.5">
                        <label htmlFor="room-join" className={LABEL}>
                          {t('room.join')}
                        </label>
                        <input
                          id="room-join"
                          name="room"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          enterKeyHint="go"
                          value={joinInput}
                          onChange={(e) => setJoinInput(e.target.value)}
                          placeholder={t('room.joinPh')}
                          className={CONTROL}
                        />
                      </div>
                      <Button
                        type="submit"
                        size="sm"
                        icon="login"
                        disabled={room.status === 'connecting' || !joinInput.trim()}
                        className="w-fit flex-none"
                      >
                        {t('room.join')}
                      </Button>
                    </form>
                    {room.status === 'connecting' && (
                      <p className="text-xs text-faint">{t('room.status.connecting')}</p>
                    )}
                    {room.error === 'notFound' && (
                      <p className="text-xs text-bad" role="alert">
                        {t('room.notFound')}
                      </p>
                    )}
                    {room.error === 'generic' && (
                      <p className="text-xs text-bad" role="alert">
                        {t('room.status.error')}
                      </p>
                    )}
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {showData && (
        <section
          aria-labelledby={headingIds.data}
          className="rounded-card border border-line bg-app p-5 sm:p-6"
        >
          <SectionHeader
            id={headingIds.data}
            icon="history"
            title={t('settings.yourData')}
            subtitle={t(account.user ? 'settings.dataNoteCloud' : 'settings.dataNote')}
          />

          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" size="sm" icon="download" onClick={exportData}>
              {t('settings.export')}
            </Button>
            <Button
              type="button"
              size="sm"
              icon="upload"
              onClick={() => fileRef.current?.click()}
            >
              {t('settings.import')}
            </Button>
            {import.meta.env.DEV && (
              <Button type="button" size="sm" icon="auto_awesome" onClick={onSample}>
                {t('settings.sample')}
              </Button>
            )}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={onImportFile}
          />

          <div
            className="mt-5 grid gap-2 border-t border-line pt-4"
            role="group"
            aria-label={t('settings.recoveryGroup')}
          >
            <details className="settings-disclosure rounded-xl border border-line bg-panel/25 px-3.5 py-1.5">
              <summary className="text-xs font-bold text-ink">
                <Icon
                  name="expand_more"
                  size={18}
                  className="settings-disclosure-chevron text-muted"
                />
                <span>{t('trash.title')}</span>
                {trashItems.length > 0 && <Chip variant="gray">{trashItems.length}</Chip>}
              </summary>
              <div className="grid gap-2.5 pb-2 pt-1.5">
                <p className="text-xs text-faint">{t('trash.note')}</p>
                {trashItems.length ? (
                  <>
                    <div className="grid gap-2">
                      {trashItems.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-app px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Chip variant="gray">{t(TRASH_ENTITY_KEY[entry.collection])}</Chip>
                              <span className="truncate text-xs font-semibold text-ink">
                                {entry.label || t('trash.untitled')}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-faint">
                              {t('trash.deletedAt', {
                                date: new Intl.DateTimeFormat(locale, {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                }).format(entry.deletedAt),
                              })}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              icon="restore"
                              aria-label={t('trash.restoreAria', {
                                name: entry.label || t('trash.untitled'),
                              })}
                              onClick={() => restoreTrashItem(entry.id)}
                            >
                              {t('trash.restore')}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="dangerGhost"
                              icon="delete_forever"
                              aria-label={t('trash.deleteForeverAria', {
                                name: entry.label || t('trash.untitled'),
                              })}
                              onClick={() => {
                                const name = entry.label || t('trash.untitled');
                                setConfirmConfig({
                                  open: true,
                                  title: t('trash.deleteForever'),
                                  message: t('trash.confirmDeleteForever', { name }),
                                  confirmLabel: t('trash.deleteForever'),
                                  variant: 'danger',
                                  onConfirm: () => purgeTrashItem(entry.id),
                                });
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="dangerGhost"
                        icon="delete_sweep"
                        onClick={() => {
                          setConfirmConfig({
                            open: true,
                            title: t('trash.emptyTrash'),
                            message: t('trash.confirmEmpty'),
                            variant: 'danger',
                            onConfirm: () => clearTrash(),
                          });
                        }}
                      >
                        {t('trash.emptyTrash')}
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-faint">{t('trash.empty')}</p>
                )}
              </div>
            </details>

            {account.enabled && (
              <details className="settings-disclosure rounded-xl border border-line bg-panel/25 px-3.5 py-1.5">
                <summary className="text-xs font-bold text-ink">
                  <Icon
                    name="expand_more"
                    size={18}
                    className="settings-disclosure-chevron text-muted"
                  />
                  <span>{t('account.backupTitle')}</span>
                  {account.backups.length > 0 && (
                    <Chip variant="gray">{account.backups.length}</Chip>
                  )}
                </summary>
                <div className="grid gap-2.5 pb-2 pt-1.5">
                  <p className="text-xs text-faint">{t('account.backupNote')}</p>
                  {account.backups.length ? (
                    <div className="grid gap-2">
                      {account.backups.map((backup) => {
                        const formattedDate = new Intl.DateTimeFormat(locale, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }).format(backup.createdAt);
                        return (
                          <div
                            key={backup.key}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-app px-3 py-2"
                          >
                            <span className="text-xs font-semibold text-muted">
                              {t('account.backupDate', { date: formattedDate })}
                            </span>
                            <div className="flex gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                icon="restore"
                                onClick={() => onRestoreBackup(backup)}
                              >
                                {t('account.restore')}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                icon="download"
                                onClick={() => onDownloadBackup(backup)}
                              >
                                {t('account.download')}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="dangerGhost"
                                icon="delete_forever"
                                aria-label={t('account.deleteBackupAria', {
                                  date: formattedDate,
                                })}
                                onClick={() => onDeleteBackup(backup)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-faint">{t('account.noBackups')}</p>
                  )}
                </div>
              </details>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-bad">{t('settings.dangerZone')}</div>
              <p className="mt-0.5 text-xs text-faint">{t('settings.dangerZoneNote')}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="dangerGhost"
              icon="delete_forever"
              onClick={onClear}
            >
              {t('settings.clear')}
            </Button>
          </div>
        </section>
      )}

      {confirmConfig && (
        <ConfirmModal
          open={confirmConfig.open}
          title={confirmConfig.title}
          message={confirmConfig.message}
          confirmLabel={confirmConfig.confirmLabel}
          variant={confirmConfig.variant}
          onConfirm={() => {
            const act = confirmConfig.onConfirm;
            setConfirmConfig(null);
            act();
          }}
          onCancel={() => setConfirmConfig(null)}
        />
      )}
    </div>
  );
}

interface SectionHeaderProps {
  id: string;
  icon: string;
  title: string;
  subtitle: string;
}

function SectionHeader({ id, icon, title, subtitle }: SectionHeaderProps) {
  return (
    <div className="flex items-start gap-3">
      <div className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-panel text-lime-ink">
        <Icon name={icon} size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 id={id} className="settings-card-title text-base font-bold tracking-tight text-ink">
          {title}
        </h2>
        <p className="settings-card-desc mt-0.5 text-xs text-muted">{subtitle}</p>
      </div>
    </div>
  );
}

interface SettingsInputProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}

function SettingsInput({
  id,
  name,
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: SettingsInputProps) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={type === 'number' ? 'decimal' : undefined}
        step={type === 'number' ? 'any' : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={CONTROL}
      />
    </div>
  );
}
