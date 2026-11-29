import type { Lang } from '@domain/entities/types';
import { localeFor } from './locale';

/** Format an ISO `YYYY-MM-DD` date for display (empty string when unset). */
export function formatDate(
  dateStr: string,
  lang: Lang,
  opts: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  },
): string {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return '';
  if (
    match &&
    (d.getFullYear() !== Number(match[1]) ||
      d.getMonth() !== Number(match[2]) - 1 ||
      d.getDate() !== Number(match[3]))
  ) {
    return '';
  }
  return d.toLocaleDateString(localeFor(lang), opts);
}

/** Current wall-clock time, used to stamp newly created tasks. */
export function nowTime(lang: Lang): string {
  try {
    return new Date().toLocaleTimeString(localeFor(lang), {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '09:05 AM';
  }
}
