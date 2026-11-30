import { describe, expect, it } from 'vitest';
import type { GameState } from '../src';
import { getCardDef, getLegalActions, refreshPayments } from '../src';
import { act, give, newGame, rejected, run, withPlayer } from './helpers';

const withCurrency = (s: GameState, currency: number) => withPlayer(s, 0, { currency });

describe('buying', () => {
  it('buying from the shop pays the cost, empties the slot and puts the card in your discard', () => {
    let s = withCurrency(newGame(), 5);
    const iid = s.players[0].shop[1]!;
    const cost = getCardDef(s.cards[iid]!.defId).cost!;
    const { state, events } = run(s, { type: 'buyShopCard', player: 0, iid });
    s = state;
    expect(s.players[0].currency).toBe(5 - cost);
    expect(s.players[0].shop).toHaveLength(2);
    expect(s.players[0].discard).toEqual([iid]);
    expect(s.cards[iid]!.owner).toBe(0);
    expect(events.at(-1)).toMatchObject({ type: 'cardBought', source: 'shop', cost });
  });

  it('cannot buy what you cannot afford', () => {
    const s = withCurrency(newGame(), 1);
    expect(rejected(s, { type: 'buyShopCard', player: 0, iid: s.players[0].shop[0]! })).toMatch(
      /Not enough currency/,
    );
  });

  it("cannot buy from the opponent's shop", () => {
    const s = withCurrency(newGame(), 9);
    expect(rejected(s, { type: 'buyShopCard', player: 0, iid: s.players[1].shop[0]! })).toMatch(
      /not in your shop/,
    );
  });

  it('buys Silver for 3 and Gold for 6 from the unlimited supply', () => {
    let s = withCurrency(newGame(), 9);
    s = act(s, { type: 'buyBasic', player: 0, cardId: 'silver' });
    s = act(s, { type: 'buyBasic', player: 0, cardId: 'gold' });
    expect(s.players[0].currency).toBe(0);
    expect(s.players[0].discard.map((i) => s.cards[i]!.defId)).toEqual(['silver', 'gold']);
  });

  it('only basic-supply cards can be bought from the supply', () => {
    const s = withCurrency(newGame(), 9);
    expect(rejected(s, { type: 'buyBasic', player: 0, cardId: 'dragon' })).toMatch(/basic supply/);
  });

  it('the first turn can buy with the four starting Silver', () => {
    let s = newGame();
    for (const iid of [...s.players[0].hand]) s = act(s, { type: 'playCard', player: 0, iid });
    expect(s.players[0].currency).toBe(4);
    s = act(s, { type: 'buyBasic', player: 0, cardId: 'silver' });
    expect(s.players[0].currency).toBe(1);
  });
});

describe('refreshing the shop', () => {
  it('the first refresh each turn is free', () => {
    const s = newGame();
    expect(refreshPayments(s, 0)).toEqual(['free']);
    const { state, events } = run(s, {
      type: 'refreshShop',
      player: 0,
      tier: 2,
      payment: 'free',
    });
    expect(state.players[0].freeRefreshes).toBe(0);
    expect(state.players[0].shop).toHaveLength(3);
    expect(events.at(-1)).toMatchObject({ type: 'shopRefreshed', tier: 2, payment: 'free' });
  });

  it('old shop cards go to the shop discard pile for their cost', () => {
    const s = newGame();
    const old = [...s.players[0].shop];
    const next = act(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'free' });
    expect(next.shopDiscards[2]).toEqual(old);
    for (const iid of next.players[0].shop) expect(old).not.toContain(iid);
  });

  it('after the free refresh, you choose between 1 currency and 3 life when both are affordable', () => {
    let s = act(newGame(), { type: 'refreshShop', player: 0, tier: 2, payment: 'free' });
    s = withCurrency(s, 2);
    expect(refreshPayments(s, 0)).toEqual(['currency', 'life']);
    expect(rejected(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'free' })).toBeTruthy();

    const byCurrency = act(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'currency' });
    expect(byCurrency.players[0].currency).toBe(1);
    expect(byCurrency.players[0].life).toBe(20);

    const byLife = act(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'life' });
    expect(byLife.players[0].currency).toBe(2);
    expect(byLife.players[0].life).toBe(17);
  });

  it('with no currency, only life is offered; paying life may not kill you', () => {
    let s = act(newGame(), { type: 'refreshShop', player: 0, tier: 2, payment: 'free' });
    expect(refreshPayments(s, 0)).toEqual(['life']);
    s = withPlayer(s, 0, { life: 3 });
    expect(refreshPayments(s, 0)).toEqual([]);
    expect(rejected(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'life' })).toMatch(
      /cannot pay/,
    );
  });

  it('cannot refresh from a tier above your shop level', () => {
    expect(
      rejected(newGame(), { type: 'refreshShop', player: 0, tier: 3, payment: 'free' }),
    ).toMatch(/shop level/);
  });

  it('reshuffles the tier discard into a new pile when the pile runs out', () => {
    let s = newGame();
    s = withPlayer(s, 0, { freeRefreshes: 99 });
    // 22 cards left in the 2-pile: 7 refreshes drain it and cycle cards through the discard.
    let reshuffled = false;
    for (let i = 0; i < 12; i++) {
      const r = run(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'free' });
      s = r.state;
      reshuffled ||= r.events.some((e) => e.type === 'shopPileReshuffled');
      expect(s.players[0].shop).toHaveLength(3);
    }
    expect(reshuffled).toBe(true);
  });
});

describe('upgrading the shop', () => {
  it('costs 3 + current level, and unlocks the next tier', () => {
    let s = withCurrency(newGame(), 5);
    const { state, events } = run(s, { type: 'upgradeShop', player: 0 });
    s = state;
    expect(s.players[0].shopLevel).toBe(3);
    expect(s.players[0].currency).toBe(0);
    expect(events.at(-1)).toEqual({ type: 'shopUpgraded', player: 0, level: 3, cost: 5 });
    s = act(s, { type: 'refreshShop', player: 0, tier: 3, payment: 'free' });
    for (const iid of s.players[0].shop) expect(getCardDef(s.cards[iid]!.defId).cost).toBe(3);
  });

  it('cannot go above level 7', () => {
    const s = withPlayer(newGame(), 0, { shopLevel: 7, currency: 50 });
    expect(rejected(s, { type: 'upgradeShop', player: 0 })).toMatch(/maximum/);
  });

  it('cannot upgrade without enough currency', () => {
    expect(rejected(withCurrency(newGame(), 4), { type: 'upgradeShop', player: 0 })).toMatch(
      /Not enough/,
    );
  });
});

describe('legal actions', () => {
  it('lists refreshes for every unlocked tier, and only affordable buys', () => {
    let s = withPlayer(newGame(), 0, { shopLevel: 4, currency: 3 });
    [s] = give(s, 0, 'well');
    const actions = getLegalActions(s, 0);
    const refreshTiers = actions.flatMap((a) => (a.type === 'refreshShop' ? [a.tier] : []));
    expect(refreshTiers).toEqual([2, 3, 4]);
    expect(actions).toContainEqual({ type: 'buyBasic', player: 0, cardId: 'silver' });
    expect(actions).not.toContainEqual({ type: 'buyBasic', player: 0, cardId: 'gold' });
    expect(actions.some((a) => a.type === 'upgradeShop')).toBe(false);
  });

  it('the waiting player can only concede', () => {
    expect(getLegalActions(newGame(), 1)).toEqual([{ type: 'concede', player: 1 }]);
  });
});
