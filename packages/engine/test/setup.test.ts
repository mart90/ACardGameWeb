import { describe, expect, it } from 'vitest';
import { awaitingPlayer, createGame, getCardDef, TIERS } from '../src';
import { expectCardsConserved, handDefs, newGame } from './helpers';

describe('setup', () => {
  it('gives each player 4 Silver in hand, an empty deck and discard, and 20 life', () => {
    const s = newGame();
    for (const p of [0, 1] as const) {
      expect(handDefs(s, p)).toEqual(['silver', 'silver', 'silver', 'silver']);
      expect(s.players[p].deck).toEqual([]);
      expect(s.players[p].discard).toEqual([]);
      expect(s.players[p].life).toBe(20);
      expect(s.players[p].shopLevel).toBe(2);
    }
  });

  it('deals each player a 3-card shop from the 2-cost pile', () => {
    const s = newGame();
    for (const p of [0, 1] as const) {
      expect(s.players[p].shop).toHaveLength(3);
      for (const iid of s.players[p].shop) {
        expect(getCardDef(s.cards[iid]!.defId).cost).toBe(2);
        expect(s.cards[iid]!.owner).toBeNull();
      }
    }
    expect(s.shopPiles[2]).toHaveLength(28 - 6);
    for (const t of TIERS.filter((t) => t !== 2)) expect(s.shopDiscards[t]).toEqual([]);
  });

  it('starts with the starting player to act, with a free refresh (fixes A14)', () => {
    const s = newGame(5, 1);
    expect(s.turnPlayer).toBe(1);
    expect(s.startingPlayer).toBe(1);
    expect(s.turnNumber).toBe(1);
    expect(awaitingPlayer(s)).toBe(1);
    expect(s.players[1].freeRefreshes).toBe(1);
  });

  it('is deterministic for a seed and varies between seeds', () => {
    expect(createGame({ seed: 77 })).toEqual(createGame({ seed: 77 }));
    const shopDefs = new Set(
      [1, 2, 3, 4, 5].map((seed) => {
        const s = newGame(seed);
        return s.players[0].shop.map((i) => s.cards[i]!.defId).join();
      }),
    );
    expect(shopDefs.size).toBeGreaterThan(1);
  });

  it('picks the starting player from the seed when not given', () => {
    const starters = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => createGame({ seed }).state.startingPlayer),
    );
    expect(starters).toEqual(new Set([0, 1]));
  });

  it('places every card in exactly one zone', () => {
    expectCardsConserved(newGame());
  });

  it('accepts rule overrides', () => {
    const { state } = createGame({ seed: 1, rules: { startingLife: 30, shopSize: 4 } });
    expect(state.players[0].life).toBe(30);
    expect(state.players[0].shop).toHaveLength(4);
  });
});
