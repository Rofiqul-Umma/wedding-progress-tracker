import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { Avatar } from '@presentation/components/ui/Avatar';
import { SegmentedFilter, type Segment } from '@presentation/components/ui/SegmentedFilter';
import { useRoom } from '@presentation/state/RoomStore';
import { useAccount } from '@presentation/state/AccountStore';
import { usePlan } from '@presentation/state/PlanStore';
import { useToast } from '@presentation/hooks/useToast';
import { buildRoomUrl, copyRoomLink, shareOrCopyRoomLink } from '@presentation/lib/share';
import { CONTROL, LABEL } from '@presentation/components/forms/FormField';

export function ShareModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const room = useRoom();
  const account = useAccount();
  const { state } = usePlan();
  const toast = useToast();

  const inRoom = room.enabled && room.status === 'connected' && !!room.roomId;
  const [tab, setTab] = useState<'email' | 'link'>(() =>
    !inRoom && account.user ? 'email' : 'link',
  );
  const [joinInput, setJoinInput] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [leavingPrompt, setLeavingPrompt] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const shareUrl = room.roomId ? buildRoomUrl(room.roomId) : '';
  const canWebShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const viewingSharedPlan = Boolean(
    account.user &&
      account.activePlanOwnerUid &&
      account.activePlanOwnerUid !== account.user.uid,
  );
  const tabOptions: Segment<'email' | 'link'>[] = [
    { value: 'email', label: t('room.tabEmail') },
    { value: 'link', label: t('room.tabLink') },
  ];

  async function handleCopy() {
    if (!room.roomId) return;
    const res = await copyRoomLink(room.roomId);
    if (res.ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast(t('room.linkCopied'));
    } else if (res.method === 'manual') {
      inputRef.current?.select();
    }
  }

  async function handleWebShare() {
    if (!room.roomId) return;
    const res = await shareOrCopyRoomLink({
      roomId: room.roomId,
      title: `${state.wedding.p1 || 'Wedding'} & ${state.wedding.p2 || 'Plan'} — Evermore`,
    });
    if (res.ok && res.method === 'clipboard') {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast(t('room.linkCopied'));
    }
  }

  async function handleCreateRoom() {
    const preferredName = account.user?.displayName || undefined;
    const newRoomId = await room.createRoom(state, account.pause, preferredName);
    if (newRoomId) {
      if (account.user) {
        void account.setActiveRoom(newRoomId);
      }
      const copyRes = await copyRoomLink(newRoomId);
      if (copyRes.ok) {
        toast(t('room.linkCopied'));
      }
    }
  }

  async function handleJoinRoom() {
    const raw = joinInput.trim();
    if (!raw) return;
    let id = raw;
    try {
      const url = new URL(raw);
      id = url.searchParams.get('room') ?? raw;
    } catch {
      /* bare id */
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

  async function handleSaveToGoogle() {
    setSavingCloud(true);
    try {
      const ok = await account.saveToCloud(state);
      if (ok) {
        toast(t('room.savedToGoogle'));
      } else {
        toast(t('room.saveFailed'));
      }
    } finally {
      setSavingCloud(false);
    }
  }

  async function handleSaveAndLeave() {
    setSavingCloud(true);
    try {
      await account.saveToCloud(state);
      await account.setActiveRoom(null);
      room.leave();
      setLeavingPrompt(false);
      onClose();
      toast(t('room.savedToGoogle'));
    } finally {
      setSavingCloud(false);
    }
  }

  async function handleLeaveWithoutSaving() {
    await account.setActiveRoom(null);
    room.leave();
    setLeavingPrompt(false);
    onClose();
  }

  function handleStartLeave() {
    if (account.user) {
      setLeavingPrompt(true);
    } else {
      room.leave();
      onClose();
    }
  }

  async function handleInviteEmail() {
    setInviteError(null);
    setInviteBusy(true);
    try {
      const res = await account.inviteEmail(inviteInput);
      if (res.ok) {
        setInviteInput('');
        toast(t('room.inviteSent'));
      } else if (res.reason === 'invalid') {
        setInviteError(t('room.inviteInvalid'));
      } else if (res.reason === 'self') {
        setInviteError(t('room.inviteSelf'));
      } else {
        setInviteError(t('room.inviteFailed'));
      }
    } finally {
      setInviteBusy(false);
    }
  }

  async function handleRevokeEmail(email: string) {
    setInviteBusy(true);
    try {
      const ok = await account.revokeEmail(email);
      if (ok) toast(t('room.revoked'));
      else toast(t('room.inviteFailed'));
    } finally {
      setInviteBusy(false);
    }
  }

  return (
    <ModalShell onClose={onClose} size="md" labelledBy="share-modal-title">
      <div className="px-6 pb-1 pt-[22px] max-[560px]:px-4 max-[560px]:pt-3.5">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-lime-ink">
          {t('room.section')}
        </div>
        <h3
          id="share-modal-title"
          className="mt-[5px] text-[22px] font-bold tracking-tight max-[560px]:text-xl"
        >
          {inRoom ? t('room.shareTitle') : t('room.collaborateTitle')}
        </h3>
        {!leavingPrompt && (
          <div className="mt-3 flex min-w-0">
            <SegmentedFilter options={tabOptions} value={tab} onChange={setTab} />
          </div>
        )}
      </div>

      <div className="grid gap-4 px-6 pb-4 pt-3 max-[560px]:px-4">
        {leavingPrompt ? (
          /* Confirmation dialog when leaving room with Google Account */
          <div className="grid gap-3.5 rounded-2xl border border-line bg-panel/35 p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-warn-soft text-warn">
                <Icon name="warning" size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <h4 className="text-[15px] font-bold text-ink">
                  {t('room.confirmLeaveSaveTitle')}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {t('room.confirmLeaveSaveDesc')}
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-col gap-2">
              <Button
                variant="lime"
                icon="cloud_upload"
                onClick={() => void handleSaveAndLeave()}
                disabled={savingCloud}
              >
                {t('room.saveAndLeave')}
              </Button>
              <Button
                variant="dangerGhost"
                icon="logout"
                onClick={() => void handleLeaveWithoutSaving()}
                disabled={savingCloud}
              >
                {t('room.leaveWithoutSaving')}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setLeavingPrompt(false)}
                disabled={savingCloud}
              >
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : tab === 'email' ? (
          /* Direct Google Account Email-Invite Collaboration (keeps auto-sync active) */
          !account.user ? (
            <>
              <div className="grid gap-3 rounded-2xl border border-line bg-panel/35 p-4">
                <p className="text-xs leading-relaxed text-muted">
                  {t('room.emailSignInHint')}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="lime"
                    icon="login"
                    onClick={() => void account.signIn(state)}
                    disabled={!account.enabled || account.status === 'signingIn'}
                  >
                    {t(account.status === 'signingIn' ? 'account.signingIn' : 'account.signIn')}
                  </Button>
                  <Button variant="ghost" icon="link" onClick={() => setTab('link')}>
                    {t('room.tabLink')}
                  </Button>
                </div>
              </div>
              <div className="flex justify-end border-t border-line pt-3">
                <Button variant="ghost" onClick={onClose}>
                  {t('common.close')}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-muted">{t('room.emailDesc')}</p>

              {viewingSharedPlan && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-lime bg-lime-soft/50 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-ink">
                    {t('room.sharedBy', { name: account.activePlanOwnerName || '' })}
                  </span>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => void account.switchPlanSpace(null)}
                  >
                    {t('room.backToMyPlan')}
                  </Button>
                </div>
              )}

              <div className="grid min-w-0 gap-2">
                <label htmlFor="invite-email-input" className={LABEL}>
                  {t('room.emailLabel')}
                </label>
                <div className="flex min-w-0 gap-2 max-[380px]:flex-col">
                  <input
                    id="invite-email-input"
                    type="email"
                    value={inviteInput}
                    onChange={(e) => {
                      setInviteInput(e.target.value);
                      if (inviteError) setInviteError(null);
                    }}
                    placeholder={t('room.emailPlaceholder')}
                    className={`${CONTROL} min-w-0 flex-1`}
                  />
                  <Button
                    variant="lime"
                    icon="mail"
                    onClick={() => void handleInviteEmail()}
                    disabled={inviteBusy || !inviteInput.trim()}
                    className="flex-none max-[380px]:w-full"
                  >
                    {t('room.inviteAction')}
                  </Button>
                </div>
                {inviteError && <p className="text-xs text-bad">{inviteError}</p>}
              </div>

              <div className="rounded-xl border border-line bg-panel/30 p-3.5">
                <div className="text-xs font-semibold text-muted">{t('room.invitedList')}</div>
                {account.invitedEmails.length ? (
                  <div className="mt-2.5 grid gap-2">
                    {account.invitedEmails.map((email) => (
                      <div
                        key={email}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-app px-3 py-2 text-xs"
                      >
                        <span className="min-w-0 truncate font-semibold text-ink">{email}</span>
                        <Button
                          size="sm"
                          variant="dangerGhost"
                          disabled={inviteBusy}
                          onClick={() => void handleRevokeEmail(email)}
                          className="flex-none"
                        >
                          {t('room.revokeAction')}
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-faint">{t('room.invitedEmpty')}</p>
                )}
              </div>

              {account.receivedInvites.length > 0 && (
                <div className="rounded-xl border border-line bg-panel/30 p-3.5">
                  <div className="text-xs font-semibold text-muted">{t('room.sharedWithYou')}</div>
                  <div className="mt-2.5 grid gap-2">
                    {account.receivedInvites.map((inv) => {
                      const isCurrent = account.activePlanOwnerUid === inv.ownerUid;
                      return (
                        <div
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-app px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-ink">
                              {inv.ownerName || inv.ownerEmail}
                            </div>
                            {inv.ownerEmail && (
                              <div className="truncate text-[11px] text-muted">{inv.ownerEmail}</div>
                            )}
                          </div>
                          {isCurrent ? (
                            <span className="rounded-full bg-lime-soft px-2.5 py-1 text-[11px] font-bold text-lime-ink">
                              {t('room.viewingShared')}
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => void account.switchPlanSpace(inv.ownerUid)}
                            >
                              {t('room.openSharedPlan')}
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end border-t border-line pt-3">
                <Button variant="ghost" onClick={onClose}>
                  {t('common.close')}
                </Button>
              </div>
            </>
          )
        ) : inRoom ? (
          /* Active Collaborative Room View */
          <>
            <p className="text-xs text-muted leading-relaxed">{t('room.shareDesc')}</p>

            {/* Room Link Input & Actions */}
            <div className="grid min-w-0 gap-2">
              <label htmlFor="room-share-url" className={LABEL}>
                {t('room.shareLinkAria')}
              </label>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <input
                  ref={inputRef}
                  id="room-share-url"
                  readOnly
                  value={shareUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className={`${CONTROL} min-w-0 flex-1`}
                />
                <div className="flex flex-none gap-2">
                  <Button
                    variant="primary"
                    icon={copied ? 'check' : 'content_copy'}
                    onClick={() => void handleCopy()}
                    className="flex-1 whitespace-nowrap sm:flex-none"
                  >
                    {t(copied ? 'toast.saved' : 'room.copyLink')}
                  </Button>
                  {canWebShare && (
                    <Button
                      variant="default"
                      icon="share"
                      onClick={() => void handleWebShare()}
                      aria-label={t('room.shareVia')}
                      title={t('room.shareVia')}
                      className="flex-none px-3"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Active Collaborators */}
            <div className="rounded-xl border border-line bg-panel/30 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-muted">
                <span>{t('room.peers_other', { count: room.peers.length })}</span>
                <span className="flex items-center gap-1.5 text-lime-ink">
                  <span className="h-2 w-2 rounded-full bg-lime animate-pulse" />
                  {t('room.status.connected')}
                </span>
              </div>
              {room.peers.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {room.peers.map((peer) => (
                    <div
                      key={peer.clientId}
                      className="flex items-center gap-2 rounded-lg border border-line bg-app px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <Avatar
                        color={peer.color}
                        letter={peer.name.charAt(0).toUpperCase()}
                        size={22}
                      />
                      <span className="truncate max-w-[120px]">{peer.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Google Sync Status / Save copy */}
            {account.user && (
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-panel/20 p-3 text-xs">
                <div className="flex items-center gap-2 text-muted">
                  <Icon name="cloud_done" size={16} className="text-lime-ink flex-none" />
                  <span>{t('room.linkedToGoogle', { email: account.user.email })}</span>
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="cloud_upload"
                    disabled={savingCloud}
                    onClick={() => void handleSaveToGoogle()}
                  >
                    {t('room.saveToGoogle')}
                  </Button>
                </div>
              </div>
            )}

            {/* Leave Room Action */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <Button
                size="sm"
                variant="dangerGhost"
                icon="logout"
                onClick={handleStartLeave}
              >
                {t('room.leave')}
              </Button>
              <Button size="sm" variant="ghost" onClick={onClose}>
                {t('common.close')}
              </Button>
            </div>
          </>
        ) : (
          /* Not in a Room: Create or Join */
          <>
            <p className="text-xs text-muted leading-relaxed">
              {t('room.collaborateDesc')}
            </p>

            <div className="grid gap-2.5 rounded-2xl border border-line bg-panel/35 p-4">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-lime-soft text-lime-ink">
                  <Icon name="sync" size={18} />
                </span>
                <span className="text-xs font-semibold text-ink">
                  {t('room.benefit1')}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-lime-soft text-lime-ink">
                  <Icon name="group" size={18} />
                </span>
                <span className="text-xs font-semibold text-ink">
                  {t('room.benefit2')}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-lime-soft text-lime-ink">
                  <Icon name="lock" size={18} />
                </span>
                <span className="text-xs font-semibold text-ink">
                  {t('room.benefit3')}
                </span>
              </div>

              <div className="pt-2">
                <Button
                  variant="lime"
                  icon="group_add"
                  onClick={() => void handleCreateRoom()}
                  disabled={room.status === 'connecting'}
                  className="w-full justify-center py-2.5"
                >
                  {room.status === 'connecting'
                    ? t('room.status.connecting')
                    : t('room.createAndShare')}
                </Button>
              </div>
            </div>

            {/* Join an Existing Room */}
            <div className="mt-1 grid gap-2 border-t border-line-2 pt-3">
              <label htmlFor="room-join-input" className={LABEL}>
                {t('room.join')}
              </label>
              <div className="flex gap-2 max-[380px]:flex-col">
                <input
                  id="room-join-input"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder={t('room.joinPh')}
                  className={`${CONTROL} min-w-0`}
                />
                <Button
                  size="sm"
                  icon="login"
                  onClick={() => void handleJoinRoom()}
                  disabled={room.status === 'connecting' || !joinInput.trim()}
                  className="flex-none max-[380px]:w-full"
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
            </div>

            <div className="flex justify-end border-t border-line pt-3">
              <Button variant="ghost" onClick={onClose}>
                {t('common.close')}
              </Button>
            </div>
          </>
        )}
      </div>
    </ModalShell>
  );
}
