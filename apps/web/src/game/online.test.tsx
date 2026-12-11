// @vitest-environment jsdom
import type { PlayerId } from '@acg/engine';
import { Room } from '@acg/server/room';
import { createSession } from '@acg/server/session';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Play } from '../pages/Play';
import { Board } from './components/Board';
import { OnlineClient, type SocketFactory, type SocketLike, type StateMessage } from './online';
import { useGame } from './store';

/*
 * Online play end to end, without a network: real server rooms and sessions, connected to the
 * client through in-memory sockets that deliver messages asynchronously, like a real one.
 */

const TOKENS: [string, string] = ['seat-zero-token', 'seat-one-token'];
const ROOM = 'room-online-test';
const game = () => useGame.getState();

let rooms: Map<string, Room>;
/** Every socket opened, so a test can drop one. */
let sockets: { drop(): void }[];

function memorySockets(): SocketFactory {
  return () => {
    const socket: SocketLike = {
      onopen: null,
      onmessage: null,
      onclose: null,
      send: (data) => queueMicrotask(() => session.receive(data)),
      close: () => queueMicrotask(() => drop()),
    };
    let open = true;
    const drop = () => {
      if (!open) return;
      open = false;
      session.close();
      socket.onclose?.();
    };
    const session = createSession({
      getRoom: (id) => rooms.get(id) ?? null,
      send: (m) => queueMicrotask(() => open && socket.onmessage?.({ data: JSON.stringify(m) })),
      disconnect: () => socket.close(),
    });
    sockets.push({ drop });
    queueMicrotask(() => socket.onopen?.());
    return socket;
  };
}

/** Joins seat 0 through the store (this browser) and returns once its first state arrived. */
async function joinAsSeatZero(token = TOKENS[0]) {
  game().joinOnline(ROOM, token, { url: 'memory', socket: memorySockets() });
  await waitFor(() => expect(game().client?.snapshot(0)).toBeTruthy());
}

/** The other player, as a bare client. */
function opponent() {
  const states: StateMessage[] = [];
  const client = new OnlineClient(
    ROOM,
    TOKENS[1],
    {
      onJoined: () => {},
      onState: (m) => states.push(m),
      onRejected: () => {},
      onStatus: () => {},
    },
    'memory',
    memorySockets(),
  );
  return { client, states };
}

beforeEach(() => {
  localStorage.clear();
  rooms = new Map([[ROOM, Room.create(ROOM, 21, ['Ann', 'Bob'], TOKENS)]]);
  sockets = [];
  useGame.setState({ client: null, online: null, toasts: [] });
  game().updateSettings({ muted: true });
});
afterEach(() => {
  game().leaveGame();
  cleanup();
});

describe('online play', () => {
  it('joins a seat and shows that seat its own view, names and log', async () => {
    await joinAsSeatZero();
    await waitFor(() => expect(game().online?.status).toBe('connected'));
    expect(game().online?.names).toEqual(['Ann', 'Bob']);
    expect(game().viewer).toBe(0);
    expect(game().revealed).toBe(true);
    const { view } = game().client!.snapshot(0)!;
    expect(view.viewer).toBe(0);
    expect(view.players[1].hand).toBeNull();
    expect(game().log.length).toBeGreaterThan(0);
    expect(game().log.every((e) => e.text[1] === null)).toBe(true);
  });

  it('plays moves both ways: each side gets the update', async () => {
    await joinAsSeatZero();
    const them = opponent();
    await waitFor(() => expect(them.states).toHaveLength(1));
    const room = rooms.get(ROOM)!;
    const mover: PlayerId = room.snapshot(0).legal.some((a) => a.type === 'endTurn') ? 0 : 1;
    const logBefore = game().log.length;

    if (mover === 0) game().dispatch({ type: 'endTurn', player: 0 });
    else them.client.act({ type: 'endTurn', player: 1 });

    await waitFor(() => expect(room.version).toBe(1));
    await waitFor(() => expect(game().client!.snapshot(0)!.view.turnPlayer).not.toBe(mover));
    await waitFor(() => expect(them.states).toHaveLength(2));
    expect(game().log.length).toBeGreaterThan(logBefore);
    expect(them.states[1]!.view.players[0].hand).toBeNull();
    them.client.close();
  });

  it('shows a rejected move as a toast and leaves the game unchanged', async () => {
    await joinAsSeatZero();
    const room = rooms.get(ROOM)!;
    const waiting: PlayerId = room.snapshot(0).legal.some((a) => a.type === 'endTurn') ? 1 : 0;
    // Seat 0 acts for the wrong player, or out of turn.
    game().dispatch({ type: 'endTurn', player: waiting === 0 ? 0 : 1 });
    await waitFor(() => expect(game().toasts.length).toBeGreaterThan(0));
    expect(room.version).toBe(0);
  });

  it('asks the server to explain refusals and preview lanes', async () => {
    await joinAsSeatZero();
    expect(await game().explain({ type: 'endTurn', player: 1 })).toMatch(/own seat/);
    expect(await game().previewLanes({ type: 'endTurn', player: 0 })).toBeNull();
  });

  it('reports a seat that cannot be taken', async () => {
    game().joinOnline(ROOM, 'wrong-token', { url: 'memory', socket: memorySockets() });
    await waitFor(() => expect(game().online?.status).toBe('failed'));
    render(<Board onExit={() => {}} />);
    expect(screen.getByText(/Couldn't join this game/)).toBeTruthy();
  });

  it('reconnects after a dropped connection, without duplicating the log', async () => {
    await joinAsSeatZero();
    const lines = game().log.length;
    render(<Board onExit={() => {}} />);
    sockets[0]!.drop();
    await waitFor(() => expect(game().online?.status).toBe('reconnecting'));
    expect(screen.getByText(/Reconnecting/)).toBeTruthy();
    await waitFor(() => expect(game().online?.status).toBe('connected'), { timeout: 3000 });
    expect(game().log.length).toBe(lines);
  });

  it('remembers the seat so the game can be rejoined', async () => {
    await joinAsSeatZero();
    expect(game().savedOnline()).toMatchObject({ room: ROOM, token: TOKENS[0] });
  });
});

describe('online lobby', () => {
  beforeEach(() => {
    rooms.set(
      ROOM,
      Room.create(ROOM, 21, ['Player 1', 'Player 2'], TOKENS, {
        lobby: true,
        settings: { timer: true },
      }),
    );
  });
  afterEach(() => rooms.get(ROOM)!.dispose());

  it('waits in the lobby until the opponent joins, then starts the clock', async () => {
    game().joinOnline(ROOM, TOKENS[0], { url: 'memory', socket: memorySockets() }, 'Ann');
    render(<Play />);
    await waitFor(() => expect(game().online?.info?.joined).toEqual([true, false]));
    expect(screen.getByRole('heading', { name: 'Lobby' })).toBeTruthy();
    expect(screen.getByText('Ann (you)')).toBeTruthy();
    expect(screen.getByText(/Timer: on/)).toBeTruthy();
    expect(game().log).toEqual([]);

    const bob = new OnlineClient(
      ROOM,
      TOKENS[1],
      { onJoined: () => {}, onState: () => {}, onRejected: () => {}, onStatus: () => {} },
      'memory',
      memorySockets(),
      'Bob',
    );
    await waitFor(() => expect(game().online?.info?.started).toBe(true));
    expect(game().online?.names).toEqual(['Ann', 'Bob']);
    expect(game().log.length).toBeGreaterThan(0);
    const clock = game().online!.info!.clock!;
    // Real time: the running clock may already have ticked a little.
    for (const ms of clock.remaining) expect(ms).toBeGreaterThan(295_000);
    expect(Math.max(...clock.remaining)).toBe(300_000);
    expect(clock.running).not.toBeNull();
    // The board replaces the lobby, with both clocks.
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Lobby' })).toBeNull());
    expect(screen.getAllByRole('timer')).toHaveLength(2);
    bob.close();
  });
});
