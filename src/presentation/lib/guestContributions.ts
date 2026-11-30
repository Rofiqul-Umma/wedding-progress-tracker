import type { Guest } from '@domain/entities/types';
import {
  guestCashContribution,
  guestTransferContribution,
} from '@domain/services/progress';

interface GuestContribution {
  kind: 'cash' | 'transfer' | 'gift';
  detail: string;
}

export function guestContributions(
  guest: Guest,
  money: (amount: number, maximumFractionDigits: number) => string,
): GuestContribution[] {
  const cashAmount = guestCashContribution(guest);
  const transferAmount = guestTransferContribution(guest);
  const giftDescription = guest.giftDescription?.trim() ?? '';
  const contributions: GuestContribution[] = [];
  if (cashAmount > 0) {
    contributions.push({ kind: 'cash', detail: money(cashAmount, 2) });
  }
  if (transferAmount > 0) {
    contributions.push({ kind: 'transfer', detail: money(transferAmount, 2) });
  }
  if (giftDescription) {
    contributions.push({ kind: 'gift', detail: giftDescription });
  }
  return contributions;
}
