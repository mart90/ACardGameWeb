import { describe, expect, it } from 'vitest';
import { eventsFor, viewFor } from '../src';
import { act, give, newGame, run, withPlayer } from './helpers';

describe('viewFor', () => {
  it("shows your own hand but only the size of the opponent's", () => {
    const s = newGame();
    const v = viewFor(s, 0);
    expect(v.players[0].hand).toEqual(s.players[0].hand);
    expect(v.players[1].hand).toBeNull();
    expect(v.players[1].handCount).toBe(4);
    for (const iid of s.players[1].hand) expect(v.cards[iid]).toBeUndefined();
  });

  it('hides deck contents and shop pile order, but shows counts', () => {
    let s = newGame();
    for (const iid of [...s.players[0].hand]) s = act(s, { type: 'playCard', player: 0, iid });
    s = act(s, { type: 'endTurn', player: 0 }); // player 0 now has a 2-card deck
    const v = viewFor(s, 1);
    expect(v.players[0].deckCount).toBe(2);
    for (const iid of s.players[0].deck) expect(v.cards[iid]).toBeUndefined();
    expect(v.shopPileCounts[2]).toBe(s.shopPiles[2].length);
    for (const iid of s.shopPiles[7]) expect(v.cards[iid]).toBeUndefined();
  });

  it('shows public zones to both players', () => {
    const s = newGame();
    for (const viewer of [0, 1] as const) {
      const v = viewFor(s, viewer);
      for (const p of [0, 1] as const) {
        for (const iid of s.players[p].shop) expect(v.cards[iid]?.defId).toBe(s.cards[iid]!.defId);
      }
    }
  });

  it('contains no hidden information in its serialized form', () => {
    const s = newGame();
    const json = JSON.stringify(viewFor(s, 0));
    for (const iid of s.players[1].hand) expect(json).not.toMatch(new RegExp(`"${iid}":`));
  });
});

describe('eventsFor', () => {
  it('redacts which cards the opponent drew, but not how many', () => {
    let s = newGame();
    for (const iid of [...s.players[0].hand]) s = act(s, { type: 'playCard', player: 0, iid });
    const { events } = run(s, { type: 'endTurn', player: 0 });
    const drawn = (viewer: 0 | 1) => eventsFor(events, viewer).find((e) => e.type === 'cardsDrawn');
    expect(drawn(0)).toMatchObject({ count: 2, iids: expect.any(Array) });
    expect(drawn(1)).toMatchObject({ count: 2, iids: null });
  });
});

describe('derived currency values', () => {
  it('shows what variable currency in your hand is worth if played now', () => {
    let s = withPlayer(newGame(), 1, { shopLevel: 4 });
    let cobalt: number, bm: number;
    [s, cobalt] = give(s, 0, 'cobalt');
    [s, bm] = give(s, 0, 'black-market');
    expect(viewFor(s, 0).derived.currencyValues[cobalt]).toBe(3); // 4 - 2 + 1
    expect(viewFor(s, 0).derived.currencyValues[bm]).toBe(0); // nothing played yet
    const gold = give(s, 0, 'gold');
    s = act(gold[0], { type: 'playCard', player: 0, iid: gold[1] });
    expect(viewFor(s, 0).derived.currencyValues[bm]).toBe(2);
    expect(viewFor(s, 0).derived.currencyValues[gold[1]]).toBe(2); // played: what it added
    // The opponent never learns about the viewer's hand.
    expect(viewFor(s, 1).derived.currencyValues[cobalt]).toBeUndefined();
  });

  it("Black market is worth nothing off-turn (the opponent's plays don't count)", () => {
    let s = newGame();
    s = act(s, { type: 'playCard', player: 0, iid: s.players[0].hand[0]! });
    const [s1, bm] = give(s, 1, 'black-market');
    expect(viewFor(s1, 1).derived.currencyValues[bm]).toBe(0);
  });
});
