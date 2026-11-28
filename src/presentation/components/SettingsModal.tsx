import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalShell } from '@presentation/components/ui/ModalShell';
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
import { useNav } from '@presentation/state/NavStore';
import { useToast } from '@presentation/hooks/useToast';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import { saveSettings } from '@application/use-cases/settings';
import { validateChangePasswordInput } from '@application/use-cases/authValidation';
import { CURRENCIES } from '@infrastructure/format/money';
import { downloadBlob, planFileSlug } from '@presentation/lib/download';
import { serializePlan } from '@application/use-cases/data';
import type { Lang, PlanCollectionKey } from '@domain/entities/types';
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
};

export function SettingsModal({ onClose: close }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { state, setState } = usePlan();
  const theme = useTheme();
  const room = useRoom();
  const account = useAccount();
  const push = usePush();
  const { go } = useNav();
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

  const [joinInput, setJoinInput] = useState('');
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmConfig, setConfirmConfig] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'lime';
    onConfirm: () => void;
  } | null>(null);
  const trashItems = state.trash ?? [];
  const inRoom = room.enabled && room.status === 'connected';

  const [currency, setCurrency] = useState(state.settings.currency);
  const [lang, setLang] = useState<Lang>(state.settings.lang);
  const [p1, setP1] = useState(state.wedding.p1);
  const [p2, setP2] = useState(state.wedding.p2);
  const [date, setDate] = useState(state.wedding.date);
  const [budget, setBudget] = useState(String(state.wedding.budget || ''));
  const [venue, setVenue] = useState(state.wedding.venue);
  const [avatar1, setAvatar1] = useState(state.wedding.avatar1);
  const [avatar2, setAvatar2] = useState(state.wedding.avatar2);
  // Only one partner's avatar grid is expanded at a time, so the modal never
  // grows two full grids tall.
  const [avatarSlot, setAvatarSlot] = useState<1 | 2 | null>(null);

  // Theme is the one preference that applies live rather than on Save — you
  // can't judge it from a dropdown label. Remembering the entering mode keeps
  // Cancel honest; `ModalShell` funnels Esc and backdrop clicks through
  // `onClose` too, so all three paths revert.
  const enteringTheme = useRef(theme.mode);
  const setTheme = theme.setMode;
  const onClose = useCallback(() => {
    setTheme(enteringTheme.current);
    close();
  }, [close, setTheme]);

  function save() {
    // Committed: the live preview becomes the kept choice.
    enteringTheme.current = theme.mode;
    setState((s) =>
      saveSettings(s, {
        settings: { currency: currency || 'USD', lang },
        wedding: {
          p1,
          p2,
          date,
          venue,
          budget: parseFloat(budget) || 0,
          avatar1,
          avatar2,
        },
      }),
    );
    onClose();
    // Resolve in the newly-chosen language: i18next hasn't switched yet this tick.
    toast(t('toast.settingsSaved', { lng: lang }));
  }

  function onImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    importData(file, () => {
      onClose();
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
        onClose();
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
        onClose();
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

  function onJoinRoom() {
    const raw = joinInput.trim();
    if (!raw) return;
    // Accept either a full share URL or a bare room id.
    let id = raw;
    try {
      const url = new URL(raw);
      id = url.searchParams.get('room') ?? raw;
    } catch {
      /* not a URL — treat as a bare id */
    }
    const preferredName = account.user?.displayName || undefined;
    void room.join(id, account.pause, preferredName).then((ok) => {
      if (ok && account.user) {
        void account.setActiveRoom(id);
      }
    });
    setJoinInput('');
  }

  async function onSaveToAccount() {
    const ok = await account.saveToCloud(state);
    if (ok) toast(t('room.savedToAccount'));
    else toast(t('room.saveFailed'));
  }

  function onLeaveRoom() {
    if (account.user) {
      setConfirmConfig({
        open: true,
        title: t('room.confirmLeaveSaveTitle'),
        message: t('room.confirmLeaveSaveDesc'),
        confirmLabel: t('room.saveAndLeave'),
        variant: 'lime',
        onConfirm: () => {
          void account.saveToCloud(state).then(() => {
            void account.setActiveRoom(null);
            room.leave();
            toast(t('room.savedToAccount'));
          });
        },
      });
    } else {
      room.leave();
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
        if (!restored) return;
        setState(restored);
        toast(t('account.restored'));
        onClose();
        go('dashboard');
      },
    });
  }

  function onDownloadBackup(backup: PlanBackupMeta) {
    const restored = account.restoreBackup(backup.key);
    if (!restored) return;
    downloadBlob(
      serializePlan(restored),
      `evermore-safety-${planFileSlug(restored)}-${backup.createdAt}.json`,
      'application/json;charset=utf-8',
    );
    toast(t('account.downloaded'));
  }

  const accountBusy =
    account.status === 'loading' ||
    account.status === 'signingIn' ||
    account.status === 'migrating';

  return (
    <ModalShell onClose={onClose} size="lg" labelledBy="settings-title">
      <div className="px-6 pb-1 pt-[22px] max-[560px]:px-4 max-[560px]:pt-3.5">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-lime-ink">
          {t('settings.eyebrow')}
        </div>
        <h3 id="settings-title" className="mt-[5px] text-[22px] font-bold tracking-tight max-[560px]:text-xl">
          {t('settings.title')}
        </h3>
      </div>

      <div className="grid gap-4 px-6 pb-2 pt-4 max-[560px]:px-4">
        {/* Preferences */}
        <section className="grid gap-3">
          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-muted">
            {t('settings.preferences')}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="set-lang" className={LABEL}>
              {t('lang.label')}
            </label>
            <Select
              id="set-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              <option value="en">{t('lang.en')}</option>
              <option value="id">{t('lang.id')}</option>
            </Select>
            <p className="text-xs text-faint">{t('lang.note')}</p>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="set-currency" className={LABEL}>
              {t('settings.currency')}
            </label>
            <Select
              id="set-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </Select>
            <p className="text-xs text-faint">{t('settings.currencyNote')}</p>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="set-theme" className={LABEL}>
              {t('settings.theme')}
            </label>
            <Select
              id="set-theme"
              value={theme.mode}
              onChange={(e) => setTheme(e.target.value as ThemeMode)}
            >
              {THEME_MODES.map((m) => (
                <option key={m} value={m}>
                  {t(`theme.${m}`)}
                </option>
              ))}
            </Select>
            <p className="text-xs text-faint">{t('settings.themeNote')}</p>
          </div>
          {push.iosInstallRequired ? (
            <div className="grid gap-1.5">
              <span className={LABEL}>{t('notif.pushLabel')}</span>
              <div className="flex items-start gap-2 rounded-[10px] border border-line bg-panel/35 p-3 text-xs text-muted">
                <Icon name="upload" size={16} className="mt-0.5 text-lime-ink flex-none" />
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
                    <Button size="sm" onClick={() => void push.disable()}>
                      {t('notif.pushDisable')}
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-muted">{t('notif.pushNote')}</span>
                    <Button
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
        </section>

        {/* Wedding details */}
        <section className="grid gap-3 border-t border-line pt-4">
          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-muted">
            {t('settings.weddingDetails')}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextInput id="set-p1" label={t('settings.p1')} value={p1} onChange={setP1} />
            <TextInput id="set-p2" label={t('settings.p2')} value={p2} onChange={setP2} />
            <TextInput
              id="set-date"
              label={t('settings.date')}
              type="date"
              value={date}
              onChange={setDate}
            />
            <TextInput
              id="set-budget"
              label={t('settings.totalBudget')}
              type="number"
              value={budget}
              onChange={setBudget}
            />
          </div>

          <div className="grid gap-2">
            <span className={LABEL}>{t('settings.avatars')}</span>
            <AvatarPicker
              label={p1 || t('settings.p1')}
              letter={(p1 || 'A')[0]}
              value={avatar1}
              onChange={setAvatar1}
              open={avatarSlot === 1}
              onToggle={() => setAvatarSlot((s) => (s === 1 ? null : 1))}
            />
            <AvatarPicker
              label={p2 || t('settings.p2')}
              letter={(p2 || 'B')[0]}
              value={avatar2}
              onChange={setAvatar2}
              open={avatarSlot === 2}
              onToggle={() => setAvatarSlot((s) => (s === 2 ? null : 2))}
            />
          </div>

          <TextInput
            id="set-venue"
            label={t('settings.venue')}
            value={venue}
            onChange={setVenue}
            placeholder={t('settings.venuePh')}
          />
        </section>

        {/* Account & cloud sync */}
        {account.enabled && (
          <section className="grid gap-3 border-t border-line pt-4">
            <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-muted">
              {t('account.section')}
            </div>
            <p className="text-xs text-faint">{t('account.note')}</p>

            {account.user ? (
              <>
                <div className="flex items-center gap-3 rounded-[12px] border border-line bg-panel/40 p-3">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-lime-soft text-sm font-extrabold text-lime-ink">
                    {(account.user.displayName || account.user.email || '?')[0]?.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-bold">
                        {account.user.displayName || account.user.email}
                      </span>
                      <Chip variant={account.user.role === 'admin' ? 'lime' : 'gray'}>
                        {t(account.user.role === 'admin' ? 'account.roleAdmin' : 'account.roleUser')}
                      </Chip>
                    </div>
                    {account.user.displayName && (
                      <div className="truncate text-xs text-muted">{account.user.email}</div>
                    )}
                    <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-lime-ink">
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          account.status === 'connected' ? 'bg-lime' : 'bg-warn',
                        )}
                      />
                      {t(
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
                    <Button size="sm" icon="refresh" onClick={() => void account.retry(state)}>
                      {t('account.retry')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    icon="key"
                    onClick={() => {
                      setPasswordOpen((v) => !v);
                      setPasswordError(null);
                    }}
                  >
                    {t('account.changePassword')}
                  </Button>
                  <Button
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
                    onSubmit={(e) => void onUpdatePassword(e)}
                    className="grid gap-2.5 rounded-xl border border-line bg-panel/30 p-3"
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
                      <span className="text-[11px] text-faint">{t('auth.passwordRules')}</span>
                      <div className="flex gap-1.5">
                        <input
                          id="settings-new-pw"
                          name="new-password"
                          type={showNewPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          enterKeyHint="done"
                          minLength={8}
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
                        onClick={() => setPasswordOpen(false)}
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
          </section>
        )}

        {/* Your data */}
        <section className="grid gap-3 border-t border-line pt-4">
          <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-muted">
            {t('settings.yourData')}
          </div>
          <p className="text-xs text-faint">
            {t(account.user ? 'settings.dataNoteCloud' : 'settings.dataNote')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon="download" onClick={exportData}>
              {t('settings.export')}
            </Button>
            <Button size="sm" icon="upload" onClick={() => fileRef.current?.click()}>
              {t('settings.import')}
            </Button>
            {import.meta.env.DEV && (
              <Button size="sm" icon="auto_awesome" onClick={onSample}>
                {t('settings.sample')}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="dangerGhost" icon="delete_forever" onClick={onClear}>
              {t('settings.clear')}
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={onImportFile}
          />
          <div className="mt-1 grid gap-2 border-t border-line-2 pt-3">
            <button
              type="button"
              aria-expanded={trashOpen}
              aria-controls="settings-trash"
              onClick={() => setTrashOpen((open) => !open)}
              className="flex items-center gap-2 text-left text-xs font-bold text-muted transition-colors hover:text-ink"
            >
              <Icon
                name="expand_more"
                size={18}
                className={cn('transition-transform', trashOpen && 'rotate-180')}
              />
              <span className="flex-1">{t('trash.title')}</span>
              {trashItems.length > 0 && <Chip variant="gray">{trashItems.length}</Chip>}
            </button>
            {trashOpen && (
              <div id="settings-trash" className="grid gap-2">
                <p className="text-xs text-faint">{t('trash.note')}</p>
                {trashItems.length ? (
                  <>
                    <div className="grid gap-2">
                      {trashItems.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-panel/35 px-3 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <Chip variant="gray">{t(TRASH_ENTITY_KEY[entry.collection])}</Chip>
                              <span className="truncate text-xs font-semibold text-ink">
                                {entry.label || t('trash.untitled')}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-faint">
                              {t('trash.deletedAt', {
                                date: new Intl.DateTimeFormat(undefined, {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                }).format(entry.deletedAt),
                              })}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              icon="restore"
                              onClick={() => restoreTrashItem(entry.id)}
                            >
                              {t('trash.restore')}
                            </Button>
                            <Button
                              size="sm"
                              variant="dangerGhost"
                              icon="delete_forever"
                              aria-label={t('trash.deleteForever')}
                              onClick={() => purgeTrashItem(entry.id)}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end">
                      <Button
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
            )}
          </div>
          {account.enabled && (
            <div className="mt-1 grid gap-2 border-t border-line-2 pt-3">
              {/* Collapsed by default: safety backups are a break-glass tool, so
                  the list would otherwise crowd the everyday data buttons above. */}
              <button
                type="button"
                aria-expanded={backupsOpen}
                aria-controls="settings-backups"
                onClick={() => setBackupsOpen((open) => !open)}
                className="flex items-center gap-2 text-left text-xs font-bold text-muted transition-colors hover:text-ink"
              >
                <Icon
                  name="expand_more"
                  size={18}
                  className={cn('transition-transform', backupsOpen && 'rotate-180')}
                />
                <span className="flex-1">{t('account.backupTitle')}</span>
                {account.backups.length > 0 && (
                  <Chip variant="gray">{account.backups.length}</Chip>
                )}
              </button>
              {backupsOpen && (
                <div id="settings-backups" className="grid gap-2">
                  <p className="text-xs text-faint">{t('account.backupNote')}</p>
                  {account.backups.length ? (
                    <div className="grid gap-2">
                      {account.backups.map((backup) => (
                        <div
                          key={backup.key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-panel/35 px-3 py-2"
                        >
                          <span className="text-xs font-semibold text-muted">
                            {t('account.backupDate', {
                              date: new Intl.DateTimeFormat(undefined, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              }).format(backup.createdAt),
                            })}
                          </span>
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              icon="restore"
                              onClick={() => onRestoreBackup(backup)}
                            >
                              {t('account.restore')}
                            </Button>
                            <Button
                              size="sm"
                              icon="download"
                              onClick={() => onDownloadBackup(backup)}
                            >
                              {t('account.download')}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-faint">{t('account.noBackups')}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Collaboration */}
        {room.enabled && (
          <section className="grid gap-3 border-t border-line pt-4">
            <div className="text-xs font-extrabold uppercase tracking-[0.04em] text-muted">
              {t('room.section')}
            </div>
            <p className="text-xs text-faint">{t('room.note')}</p>

            {inRoom ? (
              <>
                <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <span className="inline-block h-2 w-2 rounded-full bg-lime" />
                  {t('room.status.connected')}
                  <span className="text-faint">·</span>
                  <span className="text-muted">
                    {t('room.peers', { count: room.peers.length })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" icon="link" onClick={onCopyLink}>
                    {t('room.copyLink')}
                  </Button>
                  {account.user && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="cloud_upload"
                      onClick={() => void onSaveToAccount()}
                    >
                      {t('room.saveToAccount')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="dangerGhost"
                    icon="logout"
                    onClick={() => void onLeaveRoom()}
                  >
                    {t('room.leave')}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="lime"
                    icon="group_add"
                    onClick={onCreateRoom}
                    disabled={room.status === 'connecting'}
                  >
                    {t('room.create')}
                  </Button>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="grid min-w-0 flex-1 gap-1.5">
                    <label htmlFor="room-join" className={LABEL}>
                      {t('room.join')}
                    </label>
                    <input
                      id="room-join"
                      value={joinInput}
                      onChange={(e) => setJoinInput(e.target.value)}
                      placeholder={t('room.joinPh')}
                      className={CONTROL}
                    />
                  </div>
                  <Button
                    size="sm"
                    icon="login"
                    onClick={onJoinRoom}
                    disabled={room.status === 'connecting' || !joinInput.trim()}
                    className="w-fit flex-none"
                  >
                    {t('room.join')}
                  </Button>
                </div>
                {room.status === 'connecting' && (
                  <p className="text-xs text-faint">{t('room.status.connecting')}</p>
                )}
                {room.error === 'notFound' && (
                  <p className="text-xs text-bad">{t('room.notFound')}</p>
                )}
                {room.error === 'generic' && (
                  <p className="text-xs text-bad">{t('room.status.error')}</p>
                )}
              </>
            )}
          </section>
        )}
      </div>

      <div className="sticky bottom-0 z-10 flex justify-end gap-2.5 border-t border-transparent bg-app/95 px-6 pb-[22px] pt-3.5 backdrop-blur-xs max-[560px]:grid max-[560px]:grid-cols-2 max-[560px]:border-line max-[560px]:px-4 max-[560px]:pb-4">
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button variant="primary" onClick={save}>
          {t('settings.saveChanges')}
        </Button>
      </div>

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
    </ModalShell>
  );
}

interface TextInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}

function TextInput({ id, label, value, onChange, type = 'text', placeholder }: TextInputProps) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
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
