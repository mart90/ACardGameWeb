import { describe, expect, it } from 'vitest';
import { awaitingPlayer, getLegalActions, viewFor } from '../src';
import {
  act,
  give,
  giveMany,
  handDefs,
  newGame,
  playCombat,
  rejected,
  run,
  withPlayer,
} from './helpers';

describe('playing cards', () => {
  it('playing currency adds its value to the pool and moves it to "played this turn"', () => {
    let s = newGame();
    const silver = s.players[0].hand[0]!;
    const { state, events } = run(s, { type: 'playCard', player: 0, iid: silver });
    s = state;
    expect(s.players[0].currency).toBe(1);
    expect(s.players[0].played).toEqual([silver]);
    expect(s.players[0].hand).not.toContain(silver);
    expect(events.map((e) => e.type)).toEqual(['cardPlayed', 'currencyChanged']);
  });

  it('playing an action moves it to "played this turn"', () => {
    const [s0, well] = give(newGame(), 0, 'well');
    const s = act(s0, { type: 'playCard', player: 0, iid: well });
    expect(s.players[0].played).toEqual([well]);
  });

  it('a new leader removes the previous one from the game', () => {
    const [s0, first] = give(newGame(), 0, 'cleopatra');
    const [s1, second] = give(s0, 0, 'alexander');
    const s = act(s1, { type: 'playCard', player: 0, iid: first });
    expect(s.players[0].leader).toBe(first);
    const { state, events } = run(s, { type: 'playCard', player: 0, iid: second });
    expect(state.players[0].leader).toBe(second);
    expect(state.exile).toEqual([first]);
    expect(events.some((e) => e.type === 'cardExiled' && e.iid === first)).toBe(true);
  });

  it('rejects playing a card that is not in your hand', () => {
    const s = newGame();
    const theirs = s.players[1].hand[0]!;
    expect(rejected(s, { type: 'playCard', player: 0, iid: theirs })).toMatch(/not in your hand/);
  });

  it('rejects any move from the player who is not to act', () => {
    const s = newGame();
    const iid = s.players[1].hand[0]!;
    expect(rejected(s, { type: 'playCard', player: 1, iid })).toMatch(/not your move/);
    expect(rejected(s, { type: 'endTurn', player: 1 })).toMatch(/not your move/);
  });

  it('never modifies the input state', () => {
    const s = newGame();
    const before = JSON.stringify(s);
    act(s, { type: 'playCard', player: 0, iid: s.players[0].hand[0]! });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('ending the turn', () => {
  it('discards played cards, keeps the rest of the hand, draws, and passes the turn', () => {
    let s = newGame();
    const [a, b, c, d] = s.players[0].hand as [number, number, number, number];
    s = act(s, { type: 'playCard', player: 0, iid: a });
    s = act(s, { type: 'playCard', player: 0, iid: b });
    s = act(s, { type: 'endTurn', player: 0 });

    const p0 = s.players[0];
    // Unplayed cards stay in hand; the starting player draws only 2 after turn 1.
    expect(p0.hand.slice(0, 2)).toEqual([c, d]);
    expect(p0.hand).toHaveLength(4);
    expect(p0.played).toEqual([]);
    expect(p0.currency).toBe(0);
    expect(s.turnPlayer).toBe(1);
    expect(s.turnNumber).toBe(2);
    expect(awaitingPlayer(s)).toBe(1);
  });

  it('the second player draws the normal 3 at the end of their first turn', () => {
    let s = newGame();
    s = act(s, { type: 'endTurn', player: 0 });
    for (const iid of [...s.players[1].hand]) s = act(s, { type: 'playCard', player: 1, iid });
    s = act(s, { type: 'endTurn', player: 1 });
    expect(s.players[1].hand).toHaveLength(3);
  });

  it('reshuffles the discard pile into the deck when drawing from an empty deck', () => {
    let s = newGame();
    for (const iid of [...s.players[0].hand]) s = act(s, { type: 'playCard', player: 0, iid });
    const { state, events } = run(s, { type: 'endTurn', player: 0 });
    expect(events.some((e) => e.type === 'deckReshuffled' && e.count === 4)).toBe(true);
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.players[0].deck).toHaveLength(2);
    expect(state.players[0].discard).toEqual([]);
  });

  it('draws nothing when deck and discard are both empty', () => {
    const s = act(newGame(), { type: 'endTurn', player: 0 });
    expect(s.players[0].hand).toHaveLength(4);
  });

  it('applies fatigue for each card above 12 before drawing', () => {
    let s = newGame();
    for (let i = 0; i < 10; i++) s = give(s, 0, 'well')[0]; // 14 in hand
    const { state, events } = run(s, { type: 'endTurn', player: 0 });
    expect(state.players[0].life).toBe(18);
    expect(events).toContainEqual({
      type: 'lifeChanged',
      player: 0,
      delta: -2,
      life: 18,
      cause: 'fatigue',
    });
  });

  it('lethal fatigue ends the game immediately', () => {
    let s = withPlayer(newGame(), 0, { life: 1 });
    for (let i = 0; i < 9; i++) s = give(s, 0, 'well')[0]; // 13 in hand
    const { state, events } = run(s, { type: 'endTurn', player: 0 });
    expect(state.status).toEqual({ kind: 'finished', winner: 1, reason: 'life' });
    expect(events.at(-1)).toEqual({ type: 'gameEnded', winner: 1, reason: 'life' });
    expect(getLegalActions(state, 0)).toEqual([]);
    expect(awaitingPlayer(state)).toBeNull();
  });
});

describe('ending the game', () => {
  it('either player can concede at any time', () => {
    const s = act(newGame(), { type: 'concede', player: 1 });
    expect(s.status).toEqual({ kind: 'finished', winner: 0, reason: 'concede' });
    expect(rejected(s, { type: 'endTurn', player: 0 })).toMatch(/over/);
  });

  it('a timeout is rejected for the player who is not on the clock', () => {
    expect(rejected(newGame(), { type: 'timeout', player: 1 })).toMatch(/not your move/);
  });
});

describe('running out of time', () => {
  it('outside combat, a timeout ends the turn', () => {
    const { state: s, events } = run(newGame(), { type: 'timeout', player: 0 });
    expect(s.status.kind).toBe('playing');
    expect(s.turnPlayer).toBe(1);
    expect(events[0]).toEqual({ type: 'timedOut', player: 0 });
    expect(events.map((e) => e.type)).toContain('turnEnded');
  });

  it('in combat, a timeout passes', () => {
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    expect(s.combat?.priority).toBe(1);
    const { state: s1, events } = run(s, { type: 'timeout', player: 1 });
    expect(events.map((e) => e.type)).toEqual(['timedOut', 'passed']);
    expect(s1.combat?.priority).toBe(0);
  });

  it('a pending decision gets its first valid answer', () => {
    let [s, ids] = giveMany(newGame(), 0, ['alms', 'knight']);
    s = withPlayer(s, 1, { shopLevel: 4 });
    const [s1, crow] = give(s, 0, 'crow');
    s = act(s1, { type: 'playCard', player: 0, iid: crow });
    expect(s.pending.decision).toMatchObject({ prompt: 'crow.discard', min: 0 });
    const s2 = act(s, { type: 'timeout', player: 0 });
    expect(s2.pending.decision).toBeNull();
    expect(s2.players[0].hand).toContain(ids[0]); // discarded nothing
    expect(s2.turnPlayer).toBe(0); // the turn goes on; the next timeout would end it
  });
});

describe('hand persistence', () => {
  it('unplayed cards are still in hand on your next turn', () => {
    let s = newGame();
    const kept = s.players[0].hand[3]!;
    s = act(s, { type: 'endTurn', player: 0 });
    s = act(s, { type: 'endTurn', player: 1 });
    expect(s.players[0].hand).toContain(kept);
    expect(handDefs(s, 0).length).toBeGreaterThanOrEqual(4);
  });
});

describe('turn summaries', () => {
  it("records a turn's buys, and its plays and buys once it ends, for both players to see", () => {
    let s = newGame();
    for (const iid of [...s.players[0].hand]) s = act(s, { type: 'playCard', player: 0, iid });
    s = act(s, { type: 'buyBasic', player: 0, cardId: 'silver' });
    expect(s.players[0].bought).toEqual(['silver']);
    expect(viewFor(s, 1).players[0].bought).toEqual(['silver']); // buying is public

    const played = s.players[0].played.map((iid) => s.cards[iid]!.defId);
    s = act(s, { type: 'endTurn', player: 0 });
    expect(s.players[0].bought).toEqual([]);
    const summary = { played, bought: ['silver'] };
    expect(s.players[0].lastTurn).toEqual(summary);
    expect(viewFor(s, 1).players[0].lastTurn).toEqual(summary);
    expect(viewFor(s, 0).players[0].lastTurn).toEqual(summary);
  });
});
