import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatStrip } from '@presentation/components/ui/StatStrip';
import { EmptyState, EmptyRow } from '@presentation/components/ui/EmptyState';
import {
  SegmentedFilter,
  type Segment,
} from '@presentation/components/ui/SegmentedFilter';
import { Card } from '@presentation/components/ui/Card';
import { Row } from '@presentation/components/ui/Row';
import { Avatar } from '@presentation/components/ui/Avatar';
import { CartoonAvatar } from '@presentation/components/ui/CartoonAvatar';
import { Chip, type ChipVariant } from '@presentation/components/ui/Chip';
import { RowActions } from '@presentation/components/ui/RowActions';
import { Icon } from '@presentation/components/ui/Icon';
import { Select } from '@presentation/components/ui/Select';
import { usePlan } from '@presentation/state/PlanStore';
import { useSearchMatch } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useForms } from '@presentation/hooks/useForms';
import { useFormat } from '@presentation/hooks/useFormat';
import { usePlanActions } from '@presentation/hooks/usePlanActions';
import {
  useCategoryLabel,
  useCategoryFilterOptions,
} from '@presentation/hooks/useCategoryLabel';
import {
  guestsTotalPax,
  attendingPax,
  declinedPax,
  guestsAttendingCount,
  guestsDeclinedCount,
  effectiveGuestSide,
  guestsBySide,
  effectiveGuestInvitationType,
  guestsByInvitationType,
  guestCashContribution,
  guestTransferContribution,
  guestHasGift,
  guestHasContribution,
  guestsCashTotal,
  guestsTransferTotal,
  guestsMonetaryTotal,
  guestsWithGiftsCount,
} from '@domain/services/progress';
import {
  RSVP_CHIP_VARIANT,
  GUEST_SIDES,
  categoryColor,
  type RsvpStatus,
  type GuestSide,
  type GuestInvitationType,
} from '@domain/value-objects/status';
import type { Guest } from '@domain/entities/types';
import { cn } from '@presentation/lib/cn';
import { guestContributions } from '@presentation/lib/guestContributions';

type GuestFilter = 'all' | RsvpStatus;
type GuestSideFilter = 'all' | GuestSide;
type GuestInvitationFilter = 'all' | GuestInvitationType;
type GuestContributionFilter = 'all' | 'any' | 'cash' | 'transfer' | 'gift';

export function GuestsPage() {
  const { t } = useTranslation();
  const { state } = usePlan();
  const { openForm, openPreview } = useUi();
  const { guestForm } = useForms();
  const { money } = useFormat();
  const { cycleGuestRsvp, deleteGuest, loadSampleGuests } = usePlanActions();
  const catLabel = useCategoryLabel();
  const matches = useSearchMatch();

  const [filter, setFilter] = useState<GuestFilter>('all');
  const [sideFilter, setSideFilter] = useState<GuestSideFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [invitationFilter, setInvitationFilter] =
    useState<GuestInvitationFilter>('all');
  const [contributionFilter, setContributionFilter] =
    useState<GuestContributionFilter>('all');
  const [groupBySide, setGroupBySide] = useState<boolean>(true);

  const guests: Guest[] = state.guests ?? [];
  const totalCount = guests.length;
  const categoryOptions = useCategoryFilterOptions(
    'guest',
    guests.map((g) => g.category),
  );

  if (!totalCount) {
    return (
      <>
        <StatStrip
          items={[
            { label: t('guests.stripTotal'), value: 0 },
            { label: t('guests.stripPax'), value: 0 },
          ]}
        />
        <EmptyState
          icon="groups"
          title={t('guests.emptyTitle')}
          text={t('guests.emptyText')}
          actionLabel={t('topbar.addGuest')}
          onAction={() => openForm(guestForm())}
          secondaryLabel={import.meta.env.DEV ? t('guests.loadSample') : undefined}
          onSecondary={import.meta.env.DEV ? loadSampleGuests : undefined}
        />
      </>
    );
  }

  const p1Custom = state.wedding.p1.trim();
  const p2Custom = state.wedding.p2.trim();
  const p1Label = p1Custom || t('guests.sideP1');
  const p2Label = p2Custom || t('guests.sideP2');
  const bothLabel = t('guests.sideBoth');

  const sideDisplayName = (side: GuestSide): string => {
    if (side === 'p1') return p1Label;
    if (side === 'p2') return p2Label;
    return bothLabel;
  };

  const sideRoleBadge = (side: GuestSide): string | null => {
    if (side === 'p1' && p1Custom) return t('guests.sideP1');
    if (side === 'p2' && p2Custom) return t('guests.sideP2');
    return null;
  };

  const attendingCount = guestsAttendingCount(guests);
  const declinedCount = guestsDeclinedCount(guests);

  const totalPax = guestsTotalPax(guests);
  const attPax = attendingPax(guests);
  const decPax = declinedPax(guests);

  const segments: Segment<GuestFilter>[] = [
    { value: 'all', label: t('common.all'), count: totalCount },
    { value: 'attending', label: t('status.rsvp.attending'), count: attendingCount },
    { value: 'declined', label: t('status.rsvp.declined'), count: declinedCount },
  ];

  const p1Guests = guestsBySide(guests, 'p1');
  const p2Guests = guestsBySide(guests, 'p2');
  const bothGuests = guestsBySide(guests, 'both');

  const sideSegments: Segment<GuestSideFilter>[] = [
    { value: 'all', label: t('guests.sideAll'), count: totalCount },
    { value: 'p1', label: p1Label, count: p1Guests.length },
    { value: 'p2', label: p2Label, count: p2Guests.length },
    ...(bothGuests.length > 0 || sideFilter === 'both'
      ? [{ value: 'both' as const, label: bothLabel, count: bothGuests.length }]
      : []),
  ];

  const digitalCount = guestsByInvitationType(guests, 'digital').length;
  const physicalCount = guestsByInvitationType(guests, 'physical').length;
  const invitationOptions = [
    { value: 'all', label: `${t('guests.invAll')} (${totalCount})` },
    { value: 'digital', label: `${t('guests.invDigital')} (${digitalCount})` },
    { value: 'physical', label: `${t('guests.invPhysical')} (${physicalCount})` },
  ];

  const cashTotal = guestsCashTotal(guests);
  const transferTotal = guestsTransferTotal(guests);
  const monetaryTotal = guestsMonetaryTotal(guests);
  const giftCount = guestsWithGiftsCount(guests);
  const hasAnyContributions = cashTotal > 0 || transferTotal > 0 || giftCount > 0;
  const contributionOptions = [
    { value: 'all', label: `${t('guests.contribAll')} (${totalCount})` },
    {
      value: 'any',
      label: `${t('guests.contribAny')} (${guests.filter(guestHasContribution).length})`,
    },
    {
      value: 'cash',
      label: `${t('guests.cash')} (${guests.filter((g) => guestCashContribution(g) > 0).length})`,
    },
    {
      value: 'transfer',
      label: `${t('guests.transfer')} (${guests.filter((g) => guestTransferContribution(g) > 0).length})`,
    },
    {
      value: 'gift',
      label: `${t('guests.gift')} (${giftCount})`,
    },
  ];

  const invitationLabel = (inv: GuestInvitationType): string =>
    inv === 'physical' ? t('guests.invPhysical') : t('guests.invDigital');

  const visible = guests.filter((g) => {
    const gSide = effectiveGuestSide(g);
    const gCat = g.category?.trim() || '';
    const gInv = effectiveGuestInvitationType(g);
    if (filter !== 'all' && g.rsvp !== filter) return false;
    if (sideFilter !== 'all' && gSide !== sideFilter) return false;
    if (categoryFilter !== 'all' && gCat !== categoryFilter) return false;
    if (invitationFilter !== 'all' && gInv !== invitationFilter) return false;
    if (contributionFilter === 'any' && !guestHasContribution(g)) return false;
    if (contributionFilter === 'cash' && guestCashContribution(g) <= 0) return false;
    if (contributionFilter === 'transfer' && guestTransferContribution(g) <= 0) return false;
    if (contributionFilter === 'gift' && !guestHasGift(g)) return false;
    return matches(
      `${g.name} ${sideDisplayName(gSide)} ${sideRoleBadge(gSide) || ''} ${invitationLabel(gInv)} ${g.category || ''} ${catLabel(g.category)} ${g.phone || ''} ${g.notes || ''} ${g.giftDescription || ''} ${guestCashContribution(g) > 0 ? t('guests.cash') : ''} ${guestTransferContribution(g) > 0 ? t('guests.transfer') : ''} ${guestHasGift(g) ? t('guests.gift') : ''}`,
    );
  });

  const renderGuestRow = (g: Guest) => {
    const gSide = effectiveGuestSide(g);
    const gInv = effectiveGuestInvitationType(g);
    const contributions = guestContributions(g, money);
    const meta = [
      t('guests.paxUnit', { count: g.pax || 1 }),
      g.category ? catLabel(g.category) : '',
      invitationLabel(gInv),
      g.phone || '',
      g.notes || '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <Row
        key={g.id}
        onActivate={() => openPreview({ kind: 'guest', id: g.id })}
        activateLabel={t('preview.viewAria', { name: g.name })}
      >
        <Avatar
          color={categoryColor(g.category || g.name)}
          letter={g.name[0] || '?'}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-[14.5px] font-bold">
            <span className="truncate">{g.name}</span>
            {!groupBySide && (
              <span className="max-w-[110px] flex-none truncate rounded-full bg-lime-soft px-2 py-0.5 text-[10.5px] font-bold text-lime-ink max-[380px]:max-w-[78px]">
                {sideDisplayName(gSide)}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[12.5px] text-muted">{meta}</div>
          {contributions.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted">
              {contributions.map(({ kind, detail }) => (
                <li key={kind} className="min-w-0 max-w-full truncate">
                  {t('guests.contributionSummary', { type: t(`guests.${kind}`), detail })}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={() => cycleGuestRsvp(g.id)}
          aria-label={t('guests.cycleAria', {
            name: g.name,
            status: t(`status.rsvp.${g.rsvp}`),
          })}
          title={t('guests.cycleAria', {
            name: g.name,
            status: t(`status.rsvp.${g.rsvp}`),
          })}
          className="flex-none rounded-full transition-transform hover:-translate-y-px touch-manipulation"
        >
          <Chip variant={RSVP_CHIP_VARIANT[g.rsvp] as ChipVariant} dot>
            {t(`status.rsvp.${g.rsvp}`)}
          </Chip>
        </button>
        <RowActions
          onEdit={() => openForm(guestForm(g))}
          onDelete={() => deleteGuest(g.id)}
          editLabel={t('guests.editAria', { name: g.name })}
          deleteLabel={t('guests.deleteAria', { name: g.name })}
          mobileHidden
        />
      </Row>
    );
  };

  const renderSideAvatar = (side: GuestSide) => {
    const { avatar1, avatar2 } = state.wedding;
    if (side === 'p1') {
      return <CartoonAvatar value={avatar1} letter={p1Label[0] || '1'} size={32} />;
    }
    if (side === 'p2') {
      return <CartoonAvatar value={avatar2} letter={p2Label[0] || '2'} size={32} />;
    }
    return (
      <span className="flex flex-none items-center">
        <CartoonAvatar value={avatar1} letter={p1Label[0] || '1'} size={28} />
        <CartoonAvatar
          value={avatar2}
          letter={p2Label[0] || '2'}
          size={28}
          className="-ml-2 ring-2 ring-app"
        />
      </span>
    );
  };

  const groups = GUEST_SIDES.map((side) => ({
    side,
    items: visible.filter((g) => effectiveGuestSide(g) === side),
  })).filter((grp) => grp.items.length > 0);

  return (
    <>
      <StatStrip
        items={[
          { label: t('guests.stripTotal'), value: totalCount },
          { label: t('guests.stripPax'), value: totalPax },
          {
            label: t('guests.stripAttending'),
            value: `${attendingCount} (${attPax} pax)`,
          },
          {
            label: t('guests.stripDeclined'),
            value: `${declinedCount} (${decPax} pax)`,
          },
          ...(hasAnyContributions
            ? [
                {
                  label: t('guests.stripReceived'),
                  value: money(monetaryTotal, Number.isInteger(monetaryTotal) ? 0 : 2),
                },
                { label: t('guests.stripGifts'), value: giftCount },
              ]
            : []),
        ]}
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 max-[560px]:mt-2.5 max-[560px]:flex-col max-[560px]:items-stretch max-[560px]:gap-2">
        <div className="flex min-w-0 max-w-full">
          <SegmentedFilter options={segments} value={filter} onChange={setFilter} />
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 max-w-full">
            <SegmentedFilter
              options={sideSegments}
              value={sideFilter}
              onChange={setSideFilter}
            />
          </div>
          <button
            type="button"
            aria-pressed={groupBySide}
            onClick={() => setGroupBySide((v) => !v)}
            title={t('guests.groupBySide')}
            aria-label={t('guests.groupBySide')}
            className={cn(
              'inline-flex flex-none items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors max-[560px]:px-2.5 max-[560px]:py-1.5 max-[560px]:text-[12px]',
              groupBySide
                ? 'border-ink bg-ink text-on-ink shadow-sm'
                : 'border-line bg-panel text-muted hover:text-ink',
            )}
          >
            <Icon name="groups" size={16} />
            <span className="max-[420px]:sr-only">{t('guests.groupBySide')}</span>
          </button>
        </div>
        <div className="flex items-center gap-2 max-[560px]:grid max-[560px]:w-full max-[560px]:grid-cols-2">
          <Select
            id="guestCategoryFilter"
            variant="compact"
            value={categoryFilter}
            aria-label={t('guests.filterCategoryAria')}
            options={categoryOptions}
            containerClassName="max-[560px]:w-full"
            onChange={(e) => setCategoryFilter(e.target.value)}
          />
          <Select
            id="guestInvitationFilter"
            variant="compact"
            value={invitationFilter}
            aria-label={t('guests.filterInvitationAria')}
            options={invitationOptions}
            containerClassName="max-[560px]:w-full"
            onChange={(e) =>
              setInvitationFilter(e.target.value as GuestInvitationFilter)
            }
          />
          <Select
            id="guestContributionFilter"
            variant="compact"
            value={contributionFilter}
            aria-label={t('guests.filterContributionAria')}
            options={contributionOptions}
            containerClassName="max-[560px]:col-span-2 max-[560px]:w-full"
            onChange={(e) =>
              setContributionFilter(e.target.value as GuestContributionFilter)
            }
          />
        </div>
      </div>

      {visible.length ? (
        groupBySide ? (
          <div className="mt-[18px] flex flex-col gap-5 max-[560px]:mt-3.5 max-[560px]:gap-4">
            {groups.map(({ side, items }) => {
              const badge = sideRoleBadge(side);
              const grpPax = guestsTotalPax(items);
              return (
                <section key={side} aria-label={sideDisplayName(side)}>
                  <div className="mb-2 flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      {renderSideAvatar(side)}
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-[15.5px] font-bold tracking-tight">
                          {sideDisplayName(side)}
                        </h2>
                        {badge && (
                          <span className="rounded-full bg-panel px-2 py-0.5 text-[11px] font-semibold text-muted">
                            {badge}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="flex-none rounded-full bg-panel px-2.5 py-0.5 text-xs font-bold text-muted tnum">
                      {t('guests.groupSummary', {
                        count: items.length,
                        pax: grpPax,
                      })}
                    </span>
                  </div>
                  <Card>{items.map(renderGuestRow)}</Card>
                </section>
              );
            })}
          </div>
        ) : (
          <Card className="mt-[18px] max-[560px]:mt-3.5">
            {visible.map(renderGuestRow)}
          </Card>
        )
      ) : (
        <div className="mt-4">
          <EmptyRow>{t('guests.nothingStage')}</EmptyRow>
        </div>
      )}
    </>
  );
}
