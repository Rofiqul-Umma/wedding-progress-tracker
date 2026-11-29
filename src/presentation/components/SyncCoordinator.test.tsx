import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { blankState } from '@application/use-cases/data';
import type { PlanState } from '@domain/entities/types';
import type { AccountContextValue } from '@presentation/state/AccountStore';
import { AccountProvider } from '@presentation/state/AccountStore';
import { PlanProvider, usePlan } from '@presentation/state/PlanStore';
import { RoomProvider, type RoomContextValue } from '@presentation/state/RoomStore';
import { SyncCoordinator } from './SyncCoordinator';

function makePlan(over: Partial<PlanState['wedding']> = {}, vendorName?: string): PlanState {
  const base = blankState({ currency: 'USD', lang: 'en' });
  return {
    ...base,
    wedding: { ...base.wedding, ...over },
    vendors: vendorName
      ? [
          {
            id: 'v1',
            name: vendorName,
            category: 'Venue',
            cost: 1000,
            deposit: 0,
            status: 'booked',
            contact: '',
            phone: '',
            social: '',
            notes: '',
            items: [],
          },
        ]
      : [],
  };
}

function Probe({ nextVenue }: { nextVenue: string }) {
  const { state, setState } = usePlan();
  return (
    <div>
      <span data-testid="p1">{state.wedding.p1}</span>
      <span data-testid="venue">{state.wedding.venue}</span>
      <span data-testid="vendors">{state.vendors.map((v) => v.name).join(',')}</span>
      <button
        type="button"
        onClick={() =>
          setState((prev) => ({
            ...prev,
            wedding: { ...prev.wedding, venue: nextVenue },
          }))
        }
      >
        Edit Venue
      </button>
    </div>
  );
}

function Harness({
  account,
  room,
  nextVenue = 'Edited Venue',
}: {
  account: Partial<AccountContextValue>;
  room?: Partial<RoomContextValue>;
  nextVenue?: string;
}) {
  return (
    <RoomProvider override={room}>
      <PlanProvider>
        <AccountProvider override={account}>
          <SyncCoordinator />
          <Probe nextVenue={nextVenue} />
        </AccountProvider>
      </PlanProvider>
    </RoomProvider>
  );
}

describe('SyncCoordinator hydration barrier', () => {
  it('never overwrites an existing cloud account with blank local state on login', async () => {
    const user = userEvent.setup();
    const cloudPlan = makePlan({ p1: 'Rofiq', p2: 'Pasangan', venue: 'Cloud Hall' }, 'Catering Cloud');
    const save = vi.fn();
    const acctConn = { save, disconnect: vi.fn() };

    let remoteHandler: ((s: PlanState) => void) | null = null;
    const registerRemoteState = (fn: ((s: PlanState) => void) | null) => {
      remoteHandler = fn;
      if (fn) fn(cloudPlan);
    };

    const { rerender } = render(
      <Harness
        account={{
          enabled: true,
          status: 'migrating',
          connection: null,
          connectionNeedsHydration: false,
          registerRemoteState: (fn) => {
            remoteHandler = fn;
          },
        }}
      />,
    );

    expect(screen.getByTestId('venue')).toHaveTextContent('');

    // Mirrors AccountStore completing initial cloud load and flipping status to connected
    rerender(
      <Harness
        account={{
          enabled: true,
          status: 'connected',
          connection: acctConn,
          connectionNeedsHydration: true,
          registerRemoteState,
        }}
        nextVenue="Updated Cloud Hall"
      />,
    );

    expect(remoteHandler).not.toBeNull();
    expect(screen.getByTestId('p1')).toHaveTextContent('Rofiq');
    expect(screen.getByTestId('venue')).toHaveTextContent('Cloud Hall');
    expect(screen.getByTestId('vendors')).toHaveTextContent('Catering Cloud');
    expect(save).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Edit Venue' }));

    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].wedding.venue).toBe('Updated Cloud Hall');
  });

  it('syncs edits immediately when connecting to a brand-new seeded account', async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    const acctConn = { save, disconnect: vi.fn() };

    render(
      <Harness
        account={{
          enabled: true,
          status: 'connected',
          connection: acctConn,
          connectionNeedsHydration: false,
          registerRemoteState: vi.fn(),
        }}
        nextVenue="Seeded Venue"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Edit Venue' }));

    expect(save).toHaveBeenCalled();
    expect(save.mock.calls[save.mock.calls.length - 1][0].wedding.venue).toBe('Seeded Venue');
  });

  it('does not overwrite account cloud data with stale room state when leaving a room without saving', async () => {
    const user = userEvent.setup();
    const roomPlan = makePlan({ p1: 'Room Host', venue: 'Shared Room Venue' });
    const accountPlan = makePlan({ p1: 'Rofiq', venue: 'Private Cloud Venue' });

    const roomSave = vi.fn();
    const roomConn = { save: roomSave, disconnect: vi.fn() };
    const acctSave = vi.fn();
    const acctConn = { save: acctSave, disconnect: vi.fn() };
    const pause = vi.fn();
    const resume = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <Harness
        room={{
          enabled: true,
          status: 'connected',
          roomId: 'room-1',
          connection: roomConn,
          connectionNeedsHydration: true,
          registerRemoteState: (fn) => fn?.(roomPlan),
        }}
        account={{
          enabled: true,
          status: 'paused',
          connection: null,
          connectionNeedsHydration: false,
          pause,
          resume,
          registerRemoteState: vi.fn(),
        }}
      />,
    );

    expect(screen.getByTestId('venue')).toHaveTextContent('Shared Room Venue');
    expect(roomSave).not.toHaveBeenCalled();

    // Leave room: room returns to idle, SyncCoordinator triggers account resume
    rerender(
      <Harness
        room={{
          enabled: true,
          status: 'idle',
          roomId: null,
          connection: null,
          connectionNeedsHydration: false,
          registerRemoteState: vi.fn(),
        }}
        account={{
          enabled: true,
          status: 'paused',
          connection: null,
          connectionNeedsHydration: false,
          pause,
          resume,
          registerRemoteState: vi.fn(),
        }}
      />,
    );

    expect(resume).toHaveBeenCalledTimes(1);

    // Account finishes resuming and emits private cloud plan
    rerender(
      <Harness
        room={{
          enabled: true,
          status: 'idle',
          roomId: null,
          connection: null,
          connectionNeedsHydration: false,
          registerRemoteState: vi.fn(),
        }}
        account={{
          enabled: true,
          status: 'connected',
          connection: acctConn,
          connectionNeedsHydration: true,
          pause,
          resume,
          registerRemoteState: (fn) => fn?.(accountPlan),
        }}
        nextVenue="Edited Private Venue"
      />,
    );

    expect(screen.getByTestId('venue')).toHaveTextContent('Private Cloud Venue');
    expect(acctSave).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Edit Venue' }));
    expect(acctSave).toHaveBeenCalledTimes(1);
    expect(acctSave.mock.calls[0][0].wedding.venue).toBe('Edited Private Venue');
  });

  it('waits for room hydration before syncing when joining an existing room', async () => {
    const user = userEvent.setup();
    const accountPlan = makePlan({ venue: 'Personal Venue' });
    const roomPlan = makePlan({ venue: 'Existing Room Venue' });

    const acctConn = { save: vi.fn(), disconnect: vi.fn() };
    const roomSave = vi.fn();
    const roomConn = { save: roomSave, disconnect: vi.fn() };
    let roomSink: ((s: PlanState) => void) | null = null;

    function JoinHarness() {
      const [inRoom, setInRoom] = useState(false);
      return (
        <div>
          <Harness
            account={{
              enabled: true,
              status: inRoom ? 'paused' : 'connected',
              connection: inRoom ? null : acctConn,
              connectionNeedsHydration: !inRoom,
              pause: vi.fn(),
              registerRemoteState: inRoom ? vi.fn() : (fn) => fn?.(accountPlan),
            }}
            room={
              inRoom
                ? {
                    enabled: true,
                    status: 'connected',
                    roomId: 'room-2',
                    connection: roomConn,
                    connectionNeedsHydration: true,
                    registerRemoteState: (fn) => {
                      roomSink = fn;
                    },
                  }
                : { enabled: true, status: 'idle', connection: null, registerRemoteState: vi.fn() }
            }
            nextVenue="Edited Shared Venue"
          />
          <button type="button" onClick={() => setInRoom(true)}>
            Join Room
          </button>
        </div>
      );
    }

    render(<JoinHarness />);
    expect(screen.getByTestId('venue')).toHaveTextContent('Personal Venue');

    await user.click(screen.getByRole('button', { name: 'Join Room' }));

    // Connected to room, snapshot has not arrived yet -> must NOT push Personal Venue to room
    expect(roomSave).not.toHaveBeenCalled();

    act(() => {
      roomSink?.(roomPlan);
    });

    expect(screen.getByTestId('venue')).toHaveTextContent('Existing Room Venue');
    expect(roomSave).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Edit Venue' }));
    expect(roomSave).toHaveBeenCalledTimes(1);
    expect(roomSave.mock.calls[0][0].wedding.venue).toBe('Edited Shared Venue');
  });
});
