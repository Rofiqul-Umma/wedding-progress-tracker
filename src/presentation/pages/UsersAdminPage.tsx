import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { SegmentedFilter } from '@presentation/components/ui/SegmentedFilter';
import { Chip, type ChipVariant } from '@presentation/components/ui/Chip';
import { Button } from '@presentation/components/ui/Button';
import { Tabs } from '@presentation/components/ui/Tabs';
import { EmptyState } from '@presentation/components/ui/EmptyState';
import { ConfirmModal } from '@presentation/components/ui/ConfirmModal';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { Icon } from '@presentation/components/ui/Icon';
import { Select } from '@presentation/components/ui/Select';
import { UserFormModal } from '@presentation/components/admin/UserFormModal';
import { CONTROL } from '@presentation/components/forms/FormField';
import { useAccount } from '@presentation/state/AccountStore';
import { useNav } from '@presentation/state/NavStore';
import { usePlan } from '@presentation/state/PlanStore';
import { useToast } from '@presentation/hooks/useToast';
import { localeFor } from '@infrastructure/format/locale';
import { AdminUsersApiRepository } from '@infrastructure/api/AdminUsersApiRepository';
import {
  canChangeRole,
  canChangeStatus,
  canDeleteUser,
  filterUsers,
  summarizeUsers,
} from '@application/use-cases/userManagement';
import type {
  AdminAuditEntry,
  ManagedUser,
  UserDirectorySummary,
  UserRole,
  UserStatus,
} from '@domain/entities/user';
import type {
  CreateManagedUserInput,
  UserManagementRepository,
} from '@domain/repositories/UserManagementRepository';

type AdminTab = 'users' | 'audit';
type StatusFilter = UserStatus | 'all';
type RoleFilter = UserRole | 'all';

const STATUS_CHIP: Record<UserStatus, ChipVariant> = {
  pending: 'warn',
  active: 'ok',
  disabled: 'bad',
  rejected: 'gray',
};

const defaultRepo = new AdminUsersApiRepository();

function formatShortDate(iso: string | undefined, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
  }).format(d);
}

function formatDateTime(iso: string | undefined, locale: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

export function UsersAdminPage({ repo = defaultRepo }: { repo?: UserManagementRepository }) {
  const { t } = useTranslation();
  const account = useAccount();
  const { state } = usePlan();
  const { search: navSearch, setSearch: setNavSearch } = useNav();
  const toast = useToast();
  const locale = localeFor(state.settings.lang);

  const [tab, setTab] = useState<AdminTab>('users');
  const [allUsers, setAllUsers] = useState<ManagedUser[]>([]);
  const [summary, setSummary] = useState<UserDirectorySummary>({
    total: 0,
    pending: 0,
    active: 0,
    disabled: 0,
    rejected: 0,
    admins: 0,
  });
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [addOpen, setAddOpen] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: 'danger' | 'lime';
    onConfirm: () => void;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [purgePlan, setPurgePlan] = useState(false);

  const actorUid = account.user?.uid ?? '';

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await repo.listUsers();
      setAllUsers(res.users);
      setSummary(res.summary);
      setHasLoaded(true);
    } catch {
      toast(t('admin.toast.loadError'));
    } finally {
      setLoading(false);
    }
  }, [repo, t, toast]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const logs = await repo.listAuditLogs(100);
      setAuditLogs(logs);
    } catch {
      toast(t('admin.toast.loadError'));
    } finally {
      setAuditLoading(false);
    }
  }, [repo, t, toast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (tab === 'audit') {
      void loadAudit();
    }
  }, [loadAudit, tab]);

  const effectiveSummary = useMemo(
    () => (hasLoaded ? summarizeUsers(allUsers) : summary),
    [allUsers, hasLoaded, summary],
  );

  const filteredUsers = useMemo(
    () =>
      filterUsers(allUsers, {
        status: statusFilter,
        role: roleFilter,
        q: navSearch,
      }),
    [allUsers, navSearch, roleFilter, statusFilter],
  );

  function syncUpdatedUser(updated: ManagedUser) {
    setAllUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
  }

  async function handleCreateUser(input: CreateManagedUserInput) {
    const created = await repo.createUser(input);
    setAllUsers((prev) => [created, ...prev]);
    toast(t('admin.toast.created'));
  }

  async function handleApprove(target: ManagedUser) {
    setBusyUid(target.uid);
    try {
      const updated = await repo.updateUser(target.uid, { status: 'active' });
      syncUpdatedUser(updated);
      toast(t('admin.toast.approved', { name: target.displayName || target.email }));
    } catch {
      toast(t('admin.toast.actionError'));
    } finally {
      setBusyUid(null);
    }
  }

  function requestReject(target: ManagedUser) {
    setConfirmState({
      title: t('admin.confirm.rejectTitle'),
      message: t('admin.confirm.rejectMsg', { email: target.email }),
      confirmLabel: t('admin.actions.reject'),
      variant: 'danger',
      onConfirm: () => {
        setBusyUid(target.uid);
        void repo
          .updateUser(target.uid, { status: 'rejected' })
          .then((updated) => {
            syncUpdatedUser(updated);
            toast(t('admin.toast.rejected'));
          })
          .catch(() => toast(t('admin.toast.actionError')))
          .finally(() => setBusyUid(null));
      },
    });
  }

  async function handleToggleRole(target: ManagedUser) {
    const nextRole: UserRole = target.role === 'admin' ? 'user' : 'admin';
    const guard = canChangeRole(actorUid, target, nextRole, allUsers);
    if (!guard.ok) {
      toast(
        t(
          guard.reason === 'cannot_demote_self'
            ? 'admin.guards.cannotSelfDemote'
            : 'admin.guards.lastAdmin',
        ),
      );
      return;
    }
    setBusyUid(target.uid);
    try {
      const updated = await repo.updateUser(target.uid, { role: nextRole });
      syncUpdatedUser(updated);
      toast(t('admin.toast.roleUpdated'));
    } catch {
      toast(t('admin.toast.actionError'));
    } finally {
      setBusyUid(null);
    }
  }

  function requestSuspend(target: ManagedUser) {
    const guard = canChangeStatus(actorUid, target, 'disabled', allUsers);
    if (!guard.ok) {
      toast(
        t(
          guard.reason === 'cannot_disable_self'
            ? 'admin.guards.cannotSelfDisable'
            : 'admin.guards.lastAdmin',
        ),
      );
      return;
    }
    setConfirmState({
      title: t('admin.confirm.suspendTitle'),
      message: t('admin.confirm.suspendMsg', { email: target.email }),
      confirmLabel: t('admin.actions.suspend'),
      variant: 'danger',
      onConfirm: () => {
        setBusyUid(target.uid);
        void repo
          .updateUser(target.uid, { status: 'disabled' })
          .then((updated) => {
            syncUpdatedUser(updated);
            toast(t('admin.toast.suspended'));
          })
          .catch(() => toast(t('admin.toast.actionError')))
          .finally(() => setBusyUid(null));
      },
    });
  }

  async function handleEnable(target: ManagedUser) {
    setBusyUid(target.uid);
    try {
      const updated = await repo.updateUser(target.uid, { status: 'active' });
      syncUpdatedUser(updated);
      toast(t('admin.toast.enabled'));
    } catch {
      toast(t('admin.toast.actionError'));
    } finally {
      setBusyUid(null);
    }
  }

  async function handleSendReset(target: ManagedUser) {
    setBusyUid(target.uid);
    try {
      await repo.sendPasswordReset(target.uid);
      toast(t('admin.toast.resetSent', { email: target.email }));
    } catch {
      toast(t('admin.toast.actionError'));
    } finally {
      setBusyUid(null);
    }
  }

  function requestDelete(target: ManagedUser) {
    const guard = canDeleteUser(actorUid, target, allUsers);
    if (!guard.ok) {
      toast(
        t(
          guard.reason === 'cannot_delete_self'
            ? 'admin.guards.cannotSelfDelete'
            : 'admin.guards.lastAdmin',
        ),
      );
      return;
    }
    setPurgePlan(false);
    setDeleteTarget(target);
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setBusyUid(target.uid);
    try {
      await repo.deleteUser(target.uid, { purgePlan });
      setAllUsers((prev) => prev.filter((u) => u.uid !== target.uid));
      toast(t('admin.toast.deleted'));
    } catch {
      toast(t('admin.toast.actionError'));
    } finally {
      setBusyUid(null);
    }
  }

  const usersPanel = (
    <div className="grid gap-4">
      <div className="admin-toolbar flex flex-wrap items-center justify-between gap-3">
        <SegmentedFilter
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: t('admin.filterAll'), count: effectiveSummary.total },
            { value: 'pending', label: t('admin.filterPending'), count: effectiveSummary.pending },
            { value: 'active', label: t('admin.filterActive'), count: effectiveSummary.active },
            { value: 'disabled', label: t('admin.filterDisabled'), count: effectiveSummary.disabled },
            { value: 'rejected', label: t('admin.filterRejected'), count: effectiveSummary.rejected },
          ]}
        />
        <div className="admin-toolbar-controls">
          <input
            type="search"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder={t('admin.searchPlaceholder')}
            aria-label={t('admin.searchAria')}
            className={`${CONTROL} admin-toolbar-search`}
          />
          <Select
            name="role-filter"
            aria-label={t('admin.form.roleLabel')}
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
            containerClassName="admin-toolbar-select w-auto"
          >
            <option value="all">{t('admin.allRoles')}</option>
            <option value="admin">{t('admin.roles.admin')}</option>
            <option value="user">{t('admin.roles.user')}</option>
          </Select>
          <Button
            size="sm"
            variant="default"
            icon="refresh"
            onClick={() => void loadUsers()}
            disabled={loading}
          >
            {t('admin.refresh')}
          </Button>
          <Button
            size="sm"
            variant="lime"
            icon="person_add"
            onClick={() => setAddOpen(true)}
          >
            {t('admin.addUser')}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-card border border-line bg-app p-8 text-center text-sm text-muted">
          …
        </div>
      ) : filteredUsers.length === 0 ? (
        <EmptyState
          icon="groups"
          title={t('admin.emptyTitle')}
          text={t('admin.emptyText')}
        />
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="users-table-caption"
          className="admin-table-wrapper"
        >
          <table className="admin-table">
            <caption id="users-table-caption" className="visually-hidden">
              {t('admin.tableCaption')}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t('admin.colUser')}</th>
                <th scope="col">{t('admin.colRole')}</th>
                <th scope="col">{t('admin.colStatus')}</th>
                <th scope="col">{t('admin.colCreated')}</th>
                <th scope="col">{t('admin.colLastLogin')}</th>
                <th scope="col" className="admin-actions-col">
                  {t('admin.colActions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => {
                const isSelf = u.uid === actorUid;
                const rowBusy = busyUid === u.uid;
                const primaryName = u.displayName || u.email;
                const showSubEmail = Boolean(u.displayName && u.displayName !== u.email);
                const initial = (primaryName || '?').trim().charAt(0).toUpperCase();
                const roleCheck = canChangeRole(
                  actorUid,
                  u,
                  u.role === 'admin' ? 'user' : 'admin',
                  allUsers,
                );
                const disableCheck = canChangeStatus(actorUid, u, 'disabled', allUsers);
                const deleteCheck = canDeleteUser(actorUid, u, allUsers);

                return (
                  <tr key={u.uid}>
                    <th scope="row">
                      <div className="admin-user-identity">
                        <span
                          aria-hidden="true"
                          className="grid h-8 w-8 flex-none place-items-center rounded-full bg-lime-soft text-xs font-extrabold text-lime-ink"
                        >
                          {initial}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="admin-ellipsis font-bold text-ink" title={primaryName}>
                              {primaryName}
                            </span>
                            {isSelf && <Chip variant="dark">{t('admin.youBadge')}</Chip>}
                          </div>
                          {showSubEmail && (
                            <span
                              className="admin-ellipsis text-[11.5px] font-medium text-muted"
                              title={u.email}
                            >
                              {u.email}
                            </span>
                          )}
                        </div>
                      </div>
                    </th>
                    <td data-col="role" data-label={t('admin.colRole')} className="admin-nowrap">
                      <Chip variant={u.role === 'admin' ? 'lime' : 'gray'}>
                        {t(`admin.roles.${u.role}`)}
                      </Chip>
                    </td>
                    <td data-col="status" data-label={t('admin.colStatus')} className="admin-nowrap">
                      <Chip variant={STATUS_CHIP[u.status]} dot>
                        {t(`admin.statuses.${u.status}`)}
                      </Chip>
                    </td>
                    <td
                      data-col="created"
                      data-label={t('admin.colCreated')}
                      className="admin-nowrap text-muted tnum"
                    >
                      {formatShortDate(u.createdAt, locale)}
                    </td>
                    <td
                      data-col="lastLogin"
                      data-label={t('admin.colLastLogin')}
                      className="admin-nowrap text-muted tnum"
                    >
                      {u.lastLoginAt
                        ? formatShortDate(u.lastLoginAt, locale)
                        : t('admin.neverSignedIn')}
                    </td>
                    <td
                      data-col="actions"
                      data-label={t('admin.colActions')}
                      className="admin-actions-cell"
                    >
                      <div className="admin-actions-group">
                        {u.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              variant="lime"
                              icon="check"
                              disabled={rowBusy}
                              onClick={() => void handleApprove(u)}
                            >
                              <span>{t('admin.actions.approve')}</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="dangerGhost"
                              icon="close"
                              disabled={rowBusy}
                              onClick={() => requestReject(u)}
                            >
                              <span>{t('admin.actions.reject')}</span>
                            </Button>
                          </>
                        )}

                        {u.status === 'rejected' && (
                          <Button
                            size="sm"
                            variant="lime"
                            icon="check"
                            disabled={rowBusy}
                            onClick={() => void handleApprove(u)}
                          >
                            <span>{t('admin.actions.approve')}</span>
                          </Button>
                        )}

                        {u.status === 'disabled' && (
                          <Button
                            size="sm"
                            variant="lime"
                            icon="verified_user"
                            disabled={rowBusy}
                            onClick={() => void handleEnable(u)}
                          >
                            <span>{t('admin.actions.enable')}</span>
                          </Button>
                        )}

                        {u.status === 'active' && (
                          <>
                            <Button
                              size="sm"
                              variant="default"
                              disabled={rowBusy || !roleCheck.ok}
                              title={
                                !roleCheck.ok
                                  ? t(
                                      roleCheck.reason === 'cannot_demote_self'
                                        ? 'admin.guards.cannotSelfDemote'
                                        : 'admin.guards.lastAdmin',
                                    )
                                  : undefined
                              }
                              onClick={() => void handleToggleRole(u)}
                            >
                              <span>
                                {t(
                                  u.role === 'admin'
                                    ? 'admin.actions.makeUser'
                                    : 'admin.actions.makeAdmin',
                                )}
                              </span>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon="key"
                              disabled={rowBusy}
                              aria-label={`${t('admin.actions.resetPassword')} ${u.email}`}
                              title={t('admin.actions.resetPassword')}
                              onClick={() => void handleSendReset(u)}
                            >
                              <span className="admin-action-label-mobile">
                                {t('admin.actions.resetPassword')}
                              </span>
                            </Button>
                            <Button
                              size="sm"
                              variant="dangerGhost"
                              icon="block"
                              disabled={rowBusy || !disableCheck.ok}
                              aria-label={`${t('admin.actions.suspend')} ${u.email}`}
                              title={
                                !disableCheck.ok
                                  ? t(
                                      disableCheck.reason === 'cannot_disable_self'
                                        ? 'admin.guards.cannotSelfDisable'
                                        : 'admin.guards.lastAdmin',
                                    )
                                  : t('admin.actions.suspend')
                              }
                              onClick={() => requestSuspend(u)}
                            >
                              <span className="admin-action-label-mobile">
                                {t('admin.actions.suspend')}
                              </span>
                            </Button>
                          </>
                        )}

                        <Button
                          size="sm"
                          variant="dangerGhost"
                          icon="delete"
                          disabled={rowBusy || !deleteCheck.ok}
                          aria-label={`${t('admin.actions.delete')} ${u.email}`}
                          title={
                            !deleteCheck.ok
                              ? t(
                                  deleteCheck.reason === 'cannot_delete_self'
                                    ? 'admin.guards.cannotSelfDelete'
                                    : 'admin.guards.lastAdmin',
                                )
                              : t('admin.actions.delete')
                          }
                          onClick={() => requestDelete(u)}
                        >
                          <span className="admin-action-label-mobile">
                            {t('admin.actions.delete')}
                          </span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const auditPanel = (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="default"
          icon="refresh"
          onClick={() => void loadAudit()}
          disabled={auditLoading}
        >
          {t('admin.refresh')}
        </Button>
      </div>

      {auditLoading ? (
        <div className="rounded-card border border-line bg-app p-8 text-center text-sm text-muted">
          …
        </div>
      ) : auditLogs.length === 0 ? (
        <EmptyState icon="history" title={t('admin.audit.empty')} text="" />
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="audit-table-caption"
          className="admin-table-wrapper"
        >
          <table className="admin-table admin-audit-table">
            <caption id="audit-table-caption" className="visually-hidden">
              {t('admin.audit.tableCaption')}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t('admin.audit.colWhen')}</th>
                <th scope="col">{t('admin.audit.colAction')}</th>
                <th scope="col">{t('admin.audit.colTarget')}</th>
                <th scope="col">{t('admin.audit.colActor')}</th>
                <th scope="col">{t('admin.audit.colDetails')}</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((entry) => (
                <tr key={entry.id}>
                  <th scope="row" className="admin-nowrap text-muted tnum">
                    {formatDateTime(entry.createdAt, locale)}
                  </th>
                  <td data-col="action" data-label={t('admin.audit.colAction')} className="admin-nowrap">
                    <Chip variant="info">{t(`admin.audit.actions.${entry.action}`)}</Chip>
                  </td>
                  <td data-col="target" data-label={t('admin.audit.colTarget')}>
                    <span className="admin-ellipsis" title={entry.targetEmail || entry.targetUid}>
                      {entry.targetEmail || entry.targetUid}
                    </span>
                  </td>
                  <td data-col="actor" data-label={t('admin.audit.colActor')} className="text-muted">
                    <span className="admin-ellipsis" title={entry.actorEmail || entry.actorUid}>
                      {entry.actorEmail || entry.actorUid}
                    </span>
                  </td>
                  <td
                    data-col="details"
                    data-label={t('admin.audit.colDetails')}
                    className="text-xs text-muted"
                  >
                    {[
                      entry.before?.status && entry.after?.status
                        ? `${entry.before.status} → ${entry.after.status}`
                        : null,
                      entry.before?.role && entry.after?.role
                        ? `${entry.before.role} → ${entry.after.role}`
                        : null,
                      entry.note ?? null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="grid gap-5">
      <StatStrip
        items={[
          { label: t('admin.kpiTotal'), value: effectiveSummary.total },
          { label: t('admin.kpiPending'), value: effectiveSummary.pending },
          { label: t('admin.kpiActive'), value: effectiveSummary.active },
          {
            label: t('admin.kpiRestricted'),
            value: effectiveSummary.disabled + effectiveSummary.rejected,
          },
          { label: t('admin.kpiAdmins'), value: effectiveSummary.admins },
        ]}
      />

      <Tabs
        ariaLabel={t('admin.tabsLabel')}
        value={tab}
        onChange={setTab}
        items={[
          {
            id: 'users',
            label: t('admin.tabUsers'),
            badge: effectiveSummary.pending,
            content: usersPanel,
          },
          {
            id: 'audit',
            label: t('admin.tabAudit'),
            content: auditPanel,
          },
        ]}
      />

      {addOpen && (
        <UserFormModal
          onClose={() => setAddOpen(false)}
          onCreate={handleCreateUser}
        />
      )}

      {confirmState && (
        <ConfirmModal
          open
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          variant={confirmState.variant}
          onConfirm={() => {
            const act = confirmState.onConfirm;
            setConfirmState(null);
            act();
          }}
          onCancel={() => setConfirmState(null)}
        />
      )}

      {deleteTarget && (
        <ModalShell
          onClose={() => setDeleteTarget(null)}
          size="md"
          labelledBy="delete-user-title"
        >
          <div className="p-6 max-[520px]:p-5">
            <div className="flex items-start gap-3.5">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-bad-soft text-bad">
                <Icon name="delete_forever" size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 id="delete-user-title" className="text-lg font-bold leading-tight text-ink">
                  {t('admin.confirm.deleteTitle')}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {t('admin.confirm.deleteMsg', { email: deleteTarget.email })}
                </p>
              </div>
            </div>

            <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-panel/35 p-3 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={purgePlan}
                onChange={(e) => setPurgePlan(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-ink"
              />
              <span>{t('admin.confirm.purgePlanLabel')}</span>
            </label>

            <div className="mt-5 flex justify-end gap-2.5 border-t border-line pt-4">
              <Button variant="ghost" autoFocus onClick={() => setDeleteTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button variant="danger" onClick={() => void confirmDeleteUser()}>
                {t('admin.actions.delete')}
              </Button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

export default UsersAdminPage;
