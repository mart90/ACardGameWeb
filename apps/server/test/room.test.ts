import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createGame, type Action, type PlayerId } from '@acg/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { RecordStore } from '../src/records';
import { Room, type SeatUpdate } from '../src/room';

const TOKENS: [string, string] = ['token-zero', 'token-one'];
const newRoom = (seed = 3) => Room.create('room-test', seed, ['Ann', 'Bob'], TOKENS);

/** The seat the game is waiting for, and its first legal action that isn't conceding. */
function nextMove(room: Room): { seat: PlayerId; action: Action } {
  for (const seat of [0, 1] as const) {
    const action = room.snapshot(seat).legal.find((a) => a.type !== 'concede');
    if (action) return { seat, action };
  }
  throw new Error('Nobody can move');
}

describe('room', () => {
  it('seats players by their secret token only', () => {
    const room = newRoom();
    expect(room.seatFor('token-zero')).toBe(0);
    expect(room.seatFor('token-one')).toBe(1);
    expect(room.seatFor('token-two')).toBeNull();
    expect(room.seatFor('')).toBeNull();
  });

  it("gives each seat its own view: never the opponent's hand", () => {
    const room = newRoom();
    for (const seat of [0, 1] as const) {
      const { view } = room.snapshot(seat);
      expect(view.viewer).toBe(seat);
      expect(view.players[seat].hand).not.toBeNull();
      expect(view.players[seat === 0 ? 1 : 0].hand).toBeNull();
    }
  });

  it('plays legal actions and tells each seat what it may see', () => {
    const room = newRoom();
    const updates: [SeatUpdate[], SeatUpdate[]] = [[], []];
    room.subscribe(0, (u) => updates[0].push(u));
    room.subscribe(1, (u) => updates[1].push(u));
    const { seat } = nextMove(room);
    // Play the starting Silvers, so ending the turn reshuffles them and draws.
    for (;;) {
      const play = room.snapshot(seat).legal.find((a) => a.type === 'playCard');
      if (!play) break;
      expect(room.act(seat, play, room.version)).toEqual({ ok: true });
    }
    expect(room.act(seat, { type: 'endTurn', player: seat }, room.version)).toEqual({ ok: true });
    for (const s of [0, 1] as const) {
      expect(updates[s]).toHaveLength(room.version);
      expect(updates[s].at(-1)!.view.viewer).toBe(s);
      expect(updates[s].at(-1)!.version).toBe(room.version);
    }
    // Only the drawer learns which cards were drawn.
    const draw = (s: PlayerId) => {
      const e = updates[s].at(-1)!.events.find((x) => x.type === 'cardsDrawn');
      return e?.type === 'cardsDrawn' ? e : undefined;
    };
    expect(draw(seat)!.iids).toEqual(expect.any(Array));
    expect(draw(seat === 0 ? 1 : 0)!.iids).toBeNull();
    expect(updates[seat === 0 ? 1 : 0].at(-1)!.log.join(' ')).toMatch(/draws/);
  });

  it('rejects acting for the other seat, out of turn, or on a stale version', () => {
    const room = newRoom();
    const { seat } = nextMove(room);
    const other = seat === 0 ? 1 : 0;
    expect(room.act(other, { type: 'endTurn', player: seat }, 0)).toMatchObject({ ok: false });
    expect(room.act(other, { type: 'endTurn', player: other }, 0)).toMatchObject({ ok: false });
    expect(room.act(seat, { type: 'endTurn', player: seat }, 5)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/moved on/),
    });
    expect(room.version).toBe(0);
  });

  it("can't be used to probe hidden cards: same answer as for a card that doesn't exist", () => {
    const room = newRoom(11);
    const { state } = createGame({ seed: 11 });
    const { seat } = nextMove(room);
    const theirCard = state.players[seat === 0 ? 1 : 0].hand[0]!;
    const shopPileCard = state.shopPiles[5][0]!;
    const answer = (iid: number) => room.explain(seat, { type: 'playCard', player: seat, iid });
    expect(answer(theirCard)).toBe('No such card');
    expect(answer(shopPileCard)).toBe('No such card');
    expect(answer(999_999)).toBe('No such card');
  });

  it('previews lanes for a play on a target, without changing the game', () => {
    const room = newRoom(2);
    // Play until someone can play a card on a target (a block or an attachment).
    let found: { seat: PlayerId; action: Action } | null = null;
    for (let i = 0; i < 400 && !room.finished && !found; i++) {
      for (const seat of [0, 1] as const) {
        const action = room
          .snapshot(seat)
          .legal.find((a) => a.type === 'playCard' && a.target !== undefined);
        if (action) found = { seat, action };
      }
      if (found) break;
      // Prefer plays (to reach combat), otherwise anything but conceding.
      const { seat } = nextMove(room);
      const legal = room.snapshot(seat).legal.filter((a) => a.type !== 'concede');
      const move = legal.find((a) => a.type === 'playCard') ?? legal[0]!;
      room.act(seat, move, room.version);
    }
    expect(found).not.toBeNull();
    const version = room.version;
    const lanes = room.previewLanes(found!.seat, found!.action);
    expect(Array.isArray(lanes)).toBe(true);
    expect(room.version).toBe(version);
    // Only plays on a target are previewed, and only for your own seat.
    expect(room.previewLanes(found!.seat, { type: 'endTurn', player: found!.seat })).toBeNull();
    const other = found!.seat === 0 ? 1 : 0;
    expect(room.previewLanes(other, found!.action)).toBeNull();
  });

  it('rebuilds the same game and log from its record', () => {
    const room = newRoom(5);
    for (let i = 0; i < 40 && !room.finished; i++) {
      const { seat, action } = nextMove(room);
      expect(room.act(seat, action, room.version)).toEqual({ ok: true });
    }
    const copy = Room.fromRecord(JSON.parse(JSON.stringify(room.record)));
    expect(copy.version).toBe(room.version);
    for (const seat of [0, 1] as const) {
      expect(copy.snapshot(seat)).toEqual(room.snapshot(seat));
      expect(copy.log(seat)).toEqual(room.log(seat));
    }
  });
});

describe('record store', () => {
  let dir: string | null = null;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = null;
  });

  it('saves and loads records, and ignores ids that could escape its folder', () => {
    dir = mkdtempSync(path.join(tmpdir(), 'acg-records-'));
    const store = new RecordStore(dir);
    const room = newRoom();
    store.save(room.record);
    expect(store.load('room-test')).toEqual(room.record);
    expect(store.load('nothing-here')).toBeNull();
    expect(store.load('../room-test')).toBeNull();
  });
});
