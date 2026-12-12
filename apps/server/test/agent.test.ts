import { CARD_TEXT, cardText, optionLabel, promptText } from '@acg/content';
import { nextInt, seedRng, type PlayerId } from '@acg/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { actionForChoice, type AgentState } from '../src/agent';
import { agentState, type SeatState } from '../src/agent-api';
import type { CreatedRoom } from '../src/protocol';
import { Room } from '../src/room';
import { startServer, type RunningServer } from '../src/server';

const TOKENS: [string, string] = ['token-zero', 'token-one'];

/** A JSON response body, typed. */
const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;

/** The seat to move and its choices, or null if the game is over. */
function mover(room: Room): PlayerId | null {
  for (const seat of [0, 1] as const) {
    if (agentState(room, seat, room.version).status === 'your-move') return seat;
  }
  return null;
}

/** Plays random numbered choices, as an agent would. */
function playRandomly(room: Room, seed: number, steps: number, check?: (room: Room) => void) {
  let rng = seedRng(seed);
  for (let i = 0; i < steps; i++) {
    const seat = mover(room);
    if (seat === null) return;
    const state = agentState(room, seat, room.version);
    const roll = (n: number) => {
      const [k, next] = nextInt(rng, n);
      rng = next;
      return k;
    };
    let choice: number | number[];
    if (state.pick) {
      const count = state.pick.min + roll(state.pick.max - state.pick.min + 1);
      const pool = state.choices.map((_, k) => k + 1);
      choice = [];
      while (choice.length < count) choice.push(...pool.splice(roll(pool.length), 1));
    } else {
      choice = 1 + roll(state.choices.length);
    }
    const { view, legal } = room.snapshot(seat);
    const action = actionForChoice(view, legal, choice);
    if (typeof action === 'string') throw new Error(`seed ${seed} step ${i}: ${action}`);
    const result = room.act(seat, action, room.version);
    if (!result.ok) throw new Error(`seed ${seed} step ${i}: ${result.error}`);
    check?.(room);
  }
}

describe('agent text', () => {
  it('describes the game and numbers the choices', () => {
    const room = Room.create('room-agent', 4, ['Mart', 'Claude'], TOKENS);
    const seat = mover(room)!;
    const state = agentState(room, seat, 0);
    expect(state.status).toBe('your-move');
    expect(state.text).toMatch(/^You are (Mart|Claude)\. Your opponent is (Mart|Claude)\./);
    expect(state.text).toContain('## Your hand');
    expect(state.text).toContain('Silver');
    expect(state.choices).toContain('End your turn');
    expect(state.text).toContain(`${state.choices.length}. ${state.choices.at(-1)}`);
    // The other seat waits, with nothing to choose.
    const other = agentState(room, seat === 0 ? 1 : 0, 0);
    expect(other.status).toBe('waiting');
    expect(other.choices).toEqual([]);
  });

  it('turns numbered answers into actions, and explains bad answers', () => {
    const room = Room.create('room-agent', 4, ['Mart', 'Claude'], TOKENS);
    const seat = mover(room)!;
    const { view, legal } = room.snapshot(seat);
    const state = agentState(room, seat, 0);
    const end = state.choices.indexOf('End your turn') + 1;
    expect(actionForChoice(view, legal, end)).toEqual({ type: 'endTurn', player: seat });
    expect(actionForChoice(view, legal, 0)).toMatch(/Choose 1 to/);
    expect(actionForChoice(view, legal, [1, 2])).toMatch(/one number/);
    expect(actionForChoice(view, legal, 1.5)).toMatch(/whole numbers/);
    // Conceding is never offered.
    expect(state.choices.some((c) => /concede/i.test(c))).toBe(false);
  });

  it("shows this turn's plays and buys, and on your turn your opponent's last turn", () => {
    const room = Room.create('room-agent', 4, ['Mart', 'Claude'], TOKENS);
    const seat = mover(room)!;
    const other = seat === 0 ? 1 : 0;
    for (const iid of room.snapshot(seat).view.players[seat].hand ?? []) {
      room.act(seat, { type: 'playCard', player: seat, iid }, room.version);
    }
    room.act(seat, { type: 'buyBasic', player: seat, cardId: 'silver' }, room.version);
    const mine = agentState(room, seat, 0).text;
    expect(mine).toMatch(/## This turn, you\n- Played: Silver ×\d\n- Bought: Silver/);

    room.act(seat, { type: 'endTurn', player: seat }, room.version);
    const theirs = agentState(room, other, 0).text;
    expect(theirs).toMatch(
      new RegExp(
        `## ${['Mart', 'Claude'][seat]}'s last turn\\n- Played: Silver ×\\d\\n- Bought: Silver`,
      ),
    );
  });

  it("never names a card the seat can't see", () => {
    const names = Object.entries(CARD_TEXT).map(([id, t]) => ({ id, name: t.name }));
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const room = Room.create('room-agent', seed, ['Mart', 'Claude'], TOKENS);
      playRandomly(room, seed * 31, 300, (r) => {
        for (const seat of [0, 1] as const) {
          const { view } = r.snapshot(seat);
          // Everything the seat can legitimately read: visible cards (names and rules text),
          // known cards, its log, decision prompts and options, and the always-buyable basics.
          const visible = [
            ...Object.values(view.cards).map(
              (c) => `${cardText(c.defId).name} ${cardText(c.defId).text}`,
            ),
            ...view.players.flatMap((p) => p.knownHand.map((id) => cardText(id).name)),
            ...r.log(seat),
            view.decision ? promptText(view.decision.prompt) : '',
            ...(view.decision?.options.map((o) => optionLabel(view.decision!.prompt, o)) ?? []),
            'Silver Gold',
          ].join('\n');
          // "Upgrade your shop" is an action, not the Upgrade card.
          const text = agentState(r, seat, 0).text.replaceAll('Upgrade your shop', '');
          for (const { name } of names) {
            if (text.includes(name)) {
              expect(visible, `seed ${seed}: ${name} in seat ${seat}'s text`).toContain(name);
            }
          }
        }
      });
    }
  });
});

describe('seat API', () => {
  let server: RunningServer;
  let base: string;
  beforeEach(async () => {
    server = await startServer({ port: 0, host: '127.0.0.1', dataDir: null });
    base = `http://127.0.0.1:${server.port}`;
  });
  afterEach(() => server.close());

  const create = async () =>
    (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        body: JSON.stringify({ names: ['Mart', 'Claude'], seed: 4 }),
      })
    ).json()) as CreatedRoom;

  const as = (created: CreatedRoom, seat: PlayerId) => ({
    authorization: `Seat ${created.room}/${created.tokens[seat]}`,
  });

  it('turns away requests without the right seat token', async () => {
    const created = await create();
    const res = await fetch(`${base}/api/seat/state`, {
      headers: { authorization: `Seat ${created.room}/wrong-token` },
    });
    expect(res.status).toBe(401);
  });

  it('plays a turn through numbered choices, and wakes a waiting seat', async () => {
    const created = await create();
    const states = await Promise.all(
      ([0, 1] as const).map((seat) =>
        json<SeatState>(fetch(`${base}/api/seat/state`, { headers: as(created, seat) })),
      ),
    );
    const seat = states[0]!.status === 'your-move' ? 0 : 1;
    const other = seat === 0 ? 1 : 0;

    // The other seat starts waiting for its turn.
    const waiting = json<AgentState>(
      fetch(`${base}/api/seat/wait?since=0&timeout=10`, { headers: as(created, other) }),
    );

    const end = states[seat]!.choices.indexOf('End your turn') + 1;
    // A move must quote the code of the state it answers: other codes (including the other
    // seat's) are refused.
    expect(states[seat]!.code).toMatch(/^[A-Za-z0-9_-]{8}$/);
    expect(states[other]!.code).not.toBe(states[seat]!.code);
    for (const code of ['00000000', states[other]!.code]) {
      const wrong = await fetch(`${base}/api/seat/act`, {
        method: 'POST',
        headers: as(created, seat),
        body: JSON.stringify({ code, choice: end }),
      });
      expect(wrong.status).toBe(409);
    }
    const played = await fetch(`${base}/api/seat/act`, {
      method: 'POST',
      headers: as(created, seat),
      body: JSON.stringify({ code: states[seat]!.code, choice: end }),
    });
    expect(played.status).toBe(200);
    const after = await json<SeatState>(played);
    expect(after.status).toBe('waiting');
    expect(after.code).not.toBe(states[seat]!.code);
    // The old code no longer works.
    const again = await fetch(`${base}/api/seat/act`, {
      method: 'POST',
      headers: as(created, seat),
      body: JSON.stringify({ code: states[seat]!.code, choice: 1 }),
    });
    expect(again.status).toBe(409);

    const woken = await waiting;
    expect(woken.status).toBe('your-move');
    expect(woken.text).toContain('## What happened since you last looked');
  });

  it('takes its seat in a game waiting in a lobby', async () => {
    const created = (await (
      await fetch(`${base}/api/rooms`, {
        method: 'POST',
        body: JSON.stringify({ names: ['Mart', 'Player 2'], seed: 4, lobby: true }),
      })
    ).json()) as CreatedRoom;
    const state = (seat: PlayerId) =>
      json<SeatState>(fetch(`${base}/api/seat/state`, { headers: as(created, seat) }));
    // Only one player is in: nobody can move yet.
    expect((await state(1)).status).toBe('waiting');
    expect((await state(1)).choices).toEqual([]);
    // The other joins (here also through the API) and the game starts.
    const states = [await state(0), await state(1)];
    expect(states.map((s) => s.status).sort()).toEqual(['waiting', 'your-move']);
  });

  it('serves the rules and card texts', async () => {
    const rules = await json<{ text: string }>(fetch(`${base}/api/rules`));
    expect(rules.text).toMatch(/^# Rules/);
    const knight = await json<{ text: string }>(fetch(`${base}/api/cards?name=knight`));
    expect(knight.text).toMatch(/^Knight \(Unit/);
    const all = await json<{ text: string }>(fetch(`${base}/api/cards`));
    expect(all.text.split('\n').length).toBeGreaterThan(80);
  });
});
