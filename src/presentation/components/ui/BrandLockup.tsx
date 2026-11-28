import { useTranslation } from 'react-i18next';

export function BrandLockup({ variant = 'compact' }: { variant?: 'compact' | 'prominent' }) {
  const { t } = useTranslation();
  const prominent = variant === 'prominent';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap leading-tight font-extrabold tracking-tight text-ink ${prominent ? 'text-[22px]' : 'text-xl'}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 128 128"
        className={`shrink-0 ${prominent ? 'size-9 rounded-lg bg-lime text-on-lime' : 'size-7 rounded-md bg-lime-soft text-lime-ink'}`}
      >
        <path
          d="M56 56c-7-8-12-12-21-12-11 0-19 9-19 20s8 20 19 20c11 0 17-8 29-20s18-20 29-20c11 0 19 9 19 20s-8 20-19 20c-9 0-14-4-21-12"
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{t('common.appName')}</span>
    </span>
  );
}
