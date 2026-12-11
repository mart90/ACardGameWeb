import { awaitingPlayer, type PlayerId } from '@acg/engine';
import { describe, expect, it } from 'vitest';
import {
  CLOCK_DECISION_MIN_MS,
  CLOCK_INCREMENT_MS,
  CLOCK_START_MS,
  CLOCK_TURN_MIN_MS,
  type TimeSource,
} from '../src/clock';
import { Room, type RoomInfo } from '../src/room';

const TOKENS: [string, string] = ['token-zero', 'token-one'];

/** Time that only moves when told to. Due timers run in order, including ones they schedule. */
class FakeTime implements TimeSource {
  private t = 0;
  private timers: { at: number; fn: () => void; id: number }[] = [];
  private nextId = 0;
  now = () => this.t;
  schedule = (fn: () => void, ms: number) => {
    const id = this.nextId++;
    this.timers.push({ at: this.t + ms, fn, id });
    return () => {
      this.timers = this.timers.filter((timer) => timer.id !== id);
    };
  };
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      const due = this.timers.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      this.timers = this.timers.filter((timer) => timer !== due);
      this.t = due.at;
      due.fn();
    }
    this.t = end;
  }
}

function lobby(timer: boolean, time = new FakeTime()) {
  let saves = 0;
  const room = Room.create('room-clock', 3, ['Player 1', 'Player 2'], TOKENS, {
    lobby: true,
    settings: { timer },
    time,
    onAutoAction: () => saves++,
  });
  return { room, time, saves: () => saves };
}

/** The game's internal state, for checking whose move it is. */
const stateOf = (room: Room) =>
  (room as unknown as { state: Parameters<typeof awaitingPlayer>[0] }).state;

function startedGame() {
  const game = lobby(true);
  game.room.join(0);
  game.room.join(1);
  return game;
}

describe('lobby', () => {
  it('waits for both seats before anyone can act', () => {
    const { room } = lobby(false);
    expect(room.started).toBe(false);
    room.join(0, 'Ann');
    expect(room.started).toBe(false);
    expect(room.snapshot(0).legal).toEqual([]);
    expect(room.act(0, { type: 'endTurn', player: 0 }, 0)).toEqual({
      ok: false,
      error: 'Waiting for your opponent to join',
    });
    room.join(1, 'Bob');
    expect(room.started).toBe(true);
    expect(room.record.names).toEqual(['Ann', 'Bob']);
    const seat = awaitingPlayer(stateOf(room))!;
    expect(room.snapshot(seat).legal.length).toBeGreaterThan(1);
  });

  it('starts the log once both players have named themselves', () => {
    const { room } = lobby(false);
    room.join(0, 'Ann');
    expect(room.log(0)).toEqual([]);
    const updates: string[][] = [];
    room.subscribe(0, (u) => updates.push(u.log));
    room.join(1, 'Bob');
    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual(room.log(0));
    expect(room.log(0).join(' ')).toMatch(/Ann|Bob/);
    expect(room.log(0).join(' ')).not.toMatch(/Player [12]/);
  });

  it('tells subscribers when someone joins', () => {
    const { room } = lobby(true);
    const infos: RoomInfo[] = [];
    room.subscribeInfo((info) => infos.push(info));
    room.join(0, 'Ann');
    room.join(1, 'Bob');
    expect(infos.map((i) => [i.joined, i.started])).toEqual([
      [[true, false], false],
      [[true, true], true],
    ]);
    expect(infos[1]!.clock).toMatchObject({ remaining: [CLOCK_START_MS, CLOCK_START_MS] });
  });

  it('ignores names after the game has started', () => {
    const { room } = lobby(false);
    room.join(0, 'Ann');
    room.join(1, 'Bob');
    expect(room.join(1, 'Mallory')).toBe(false);
    expect(room.record.names).toEqual(['Ann', 'Bob']);
  });

  it('games without a lobby start right away, untimed', () => {
    const room = Room.create('room-x', 3, ['Ann', 'Bob'], TOKENS);
    expect(room.started).toBe(true);
    expect(room.info().clock).toBeNull();
  });
});

describe('clock', () => {
  it("doesn't run in the lobby", () => {
    const { room, time } = lobby(true);
    room.join(0);
    time.advance(60_000);
    expect(room.info().clock).toEqual({
      remaining: [CLOCK_START_MS, CLOCK_START_MS],
      running: null,
    });
  });

  it('runs for whoever the game is waiting for', () => {
    const { room, time } = startedGame();
    const p = awaitingPlayer(stateOf(room))!;
    time.advance(10_000);
    const { clock } = room.info();
    expect(clock!.running).toBe(p);
    expect(clock!.remaining[p]).toBe(CLOCK_START_MS - 10_000);
    expect(clock!.remaining[1 - p]).toBe(CLOCK_START_MS);
  });

  it('adds the increment to the player whose turn ended', () => {
    const { room, time } = startedGame();
    const p = awaitingPlayer(stateOf(room))!;
    time.advance(10_000);
    expect(room.act(p, { type: 'endTurn', player: p }, room.version)).toEqual({ ok: true });
    const { clock } = room.info();
    expect(clock!.remaining[p]).toBe(CLOCK_START_MS - 10_000 + CLOCK_INCREMENT_MS);
    expect(clock!.running).toBe(1 - p);
  });

  it("ends the turn when the turn player's time runs out, and saves the game", () => {
    const { room, time, saves } = startedGame();
    const p = awaitingPlayer(stateOf(room))! as PlayerId;
    const turn = stateOf(room).turnNumber;
    time.advance(CLOCK_START_MS);
    expect(stateOf(room).turnNumber).toBe(turn + 1);
    expect(room.record.actions).toEqual([{ type: 'timeout', player: p }]);
    expect(room.log(0).join('\n')).toMatch(/ran out of time/);
    expect(saves()).toBe(1);
    expect(room.info().clock!.remaining[p]).toBe(CLOCK_INCREMENT_MS);
  });

  it('keeps time through a server restart', () => {
    const { room, time } = startedGame();
    const p = awaitingPlayer(stateOf(room))!;
    time.advance(10_000);
    room.act(p, { type: 'endTurn', player: p }, room.version);
    room.dispose();
    const restored = Room.fromRecord(JSON.parse(JSON.stringify(room.record)), { time });
    expect(restored.info().clock!.remaining[p]).toBe(CLOCK_START_MS - 10_000 + CLOCK_INCREMENT_MS);
    expect(restored.info().clock!.running).toBe(1 - p);
    restored.dispose();
  });

  it('stops when the game ends', () => {
    const { room, time } = startedGame();
    room.act(0, { type: 'concede', player: 0 }, room.version);
    time.advance(CLOCK_START_MS * 2);
    expect(room.record.actions).toHaveLength(1);
    expect(room.info().clock!.running).toBeNull();
  });

  it('gives at least 10 seconds per combat decision and 30 seconds per turn', () => {
    const { room, time } = lobby(true);
    // The turn player holds two Swordsmen, to attack with.
    const state = stateOf(room);
    const p = state.turnPlayer;
    const q = (1 - p) as PlayerId;
    const [a, b] = state.players[p].hand;
    state.cards[a!]!.defId = 'swordsman';
    state.cards[b!]!.defId = 'swordsman';
    room.join(0);
    room.join(1);
    const clock = () => room.info().clock!;

    expect(room.act(p, { type: 'playCard', player: p, iid: a! }, room.version)).toEqual({
      ok: true,
    });
    expect(clock().running).toBe(q);
    // The defender's bank runs out: they pass.
    time.advance(CLOCK_START_MS);
    expect(room.record.actions.at(-1)).toEqual({ type: 'timeout', player: q });
    expect(clock().running).toBe(p);
    // Their next combat decision still gets 10 seconds.
    room.act(p, { type: 'playCard', player: p, iid: b! }, room.version);
    expect(clock()).toEqual({ remaining: [expect.any(Number), expect.any(Number)], running: q });
    expect(clock().remaining[q]).toBe(CLOCK_DECISION_MIN_MS);
    time.advance(CLOCK_DECISION_MIN_MS);
    expect(room.record.actions.at(-1)).toEqual({ type: 'timeout', player: q });
    // Combat resolves; when the attacker ends the turn, the defender's turn gets 30 seconds.
    room.act(p, { type: 'pass', player: p }, room.version);
    expect(stateOf(room).combat).toBeNull();
    room.act(p, { type: 'endTurn', player: p }, room.version);
    expect(clock().running).toBe(q);
    expect(clock().remaining[q]).toBe(CLOCK_TURN_MIN_MS);
  });

  it('keeps a bank above the minimums as it is', () => {
    const { room } = startedGame();
    const p = awaitingPlayer(stateOf(room))!;
    room.act(p, { type: 'endTurn', player: p }, room.version);
    expect(room.info().clock!.remaining[1 - p]).toBe(CLOCK_START_MS);
  });
});
