import type { Guest } from '@domain/entities/types';

interface GuestContribution {
  kind: 'cash' | 'transfer' | 'gift';
  detail: string;
}

export function guestContributions(
  guest: Guest,
  money: (amount: number, maximumFractionDigits: number) => string,
): GuestContribution[] {
  const { cashAmount = 0, transferAmount = 0, giftDescription } = guest;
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
