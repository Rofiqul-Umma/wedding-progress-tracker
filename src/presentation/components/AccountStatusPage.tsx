import { useTranslation } from 'react-i18next';
import { Icon } from '@presentation/components/ui/Icon';
import { Button } from '@presentation/components/ui/Button';
import { useAccount, type AccountStatus } from '@presentation/state/AccountStore';
import { usePlan } from '@presentation/state/PlanStore';

export function AccountStatusPage({
  status,
}: {
  status: Extract<AccountStatus, 'loading' | 'pendingApproval' | 'rejected' | 'disabled' | 'error'>;
}) {
  const { t } = useTranslation();
  const account = useAccount();
  const { state } = usePlan();

  if (status === 'loading') {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-bg px-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-app px-8 py-7 shadow-md">
          <div className="text-[20px] font-extrabold tracking-tight text-ink">
            EVER<b className="text-lime-ink">MORE</b>
          </div>
          <p className="text-xs font-semibold text-muted">{t('auth.loadingAccount')}</p>
        </div>
      </div>
    );
  }

  const config = {
    pendingApproval: {
      icon: 'hourglass_top' as const,
      tone: 'bg-warn-soft text-warn',
      title: t('auth.status.pendingTitle'),
      desc: t('auth.status.pendingDesc'),
    },
    rejected: {
      icon: 'block' as const,
      tone: 'bg-bad-soft text-bad',
      title: t('auth.status.rejectedTitle'),
      desc: t('auth.status.rejectedDesc'),
    },
    disabled: {
      icon: 'person_off' as const,
      tone: 'bg-bad-soft text-bad',
      title: t('auth.status.disabledTitle'),
      desc: t('auth.status.disabledDesc'),
    },
    error: {
      icon: 'warning' as const,
      tone: 'bg-bad-soft text-bad',
      title: t('auth.status.errorTitle'),
      desc: account.error ? t(`account.error.${account.error}`) : t('auth.status.errorDesc'),
    },
  }[status];

  return (
    <div className="grid min-h-[100dvh] place-items-center bg-bg px-4 py-6">
      <div className="w-full max-w-[440px] rounded-[20px] border border-line bg-app p-6 text-center shadow-md">
        <div className={`mx-auto grid h-12 w-12 place-items-center rounded-2xl ${config.tone}`}>
          <Icon name={config.icon} size={24} />
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-ink">{config.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{config.desc}</p>

        <div className="mt-6 flex flex-col gap-2">
          {status === 'error' && (
            <Button
              type="button"
              variant="lime"
              icon="refresh"
              onClick={() => void account.retry(state)}
              className="w-full justify-center"
            >
              {t('account.retry')}
            </Button>
          )}
          <Button
            type="button"
            variant={status === 'error' ? 'ghost' : 'primary'}
            icon="logout"
            onClick={() => {
              if (account.user) void account.signOut();
              else account.clearAuthStatus();
            }}
            className="w-full justify-center"
          >
            {t(account.user ? 'account.signOut' : 'auth.backToSignIn')}
          </Button>
        </div>
      </div>
    </div>
  );
}
