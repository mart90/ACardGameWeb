import { describe, expect, it } from 'vitest';
import type { GameState } from '../src';
import {
  applyAction,
  costOf,
  effectiveShopLevel,
  getCardDef,
  getLegalActions,
  laneOutcome,
  powerOf,
  defenseOf,
  viewFor,
} from '../src';
import {
  act,
  decide,
  defsOf,
  give,
  giveMany,
  handDefs,
  newGame,
  playCombat,
  playNew,
  rejected,
  setLeader,
  withPlayer,
} from './helpers';

// Currency, leaders and actions. Player 0 is the turn player unless stated otherwise.

const withDeck = (s: GameState, p: 0 | 1, n: number) =>
  giveMany(s, p, Array(n).fill('well'), 'deck')[0];

describe('currency', () => {
  it('Silver and Gold add 1 and 2', () => {
    let { state: s } = playNew(newGame(), 0, 'silver');
    s = playNew(s, 0, 'gold').state;
    expect(s.players[0].currency).toBe(3);
  });

  it.each([
    [2, 4, 3],
    [3, 3, 1],
    [4, 2, 0],
  ] as const)('Cobalt at shop level %i vs opponent %i is worth %i', (mine, theirs, value) => {
    let s = withPlayer(newGame(), 0, { shopLevel: mine });
    s = withPlayer(s, 1, { shopLevel: theirs });
    expect(playNew(s, 0, 'cobalt').state.players[0].currency).toBe(value);
  });

  it('Black market is worth the highest currency played this turn', () => {
    let { state: s } = playNew(newGame(), 0, 'silver');
    s = playNew(s, 0, 'gold').state;
    s = playNew(s, 0, 'black-market').state;
    expect(s.players[0].currency).toBe(1 + 2 + 2);
    expect(playNew(newGame(), 0, 'black-market').state.players[0].currency).toBe(0);
  });

  it('buying Black market exiles the currency used to pay for it', () => {
    let s = newGame();
    let silver: number, gold: number, bm: number;
    ({ state: s, iid: silver } = playNew(s, 0, 'silver'));
    ({ state: s, iid: gold } = playNew(s, 0, 'gold'));
    [s, bm] = give(s, 0, 'black-market', 'shop');
    s = act(s, { type: 'buyShopCard', player: 0, iid: bm });
    // Paid 3: the most recent currency first (Gold, 2), then Silver (1).
    expect(s.exile).toEqual(expect.arrayContaining([gold, silver]));
    expect(s.players[0].played).toEqual([]);
  });

  it('Diamond adds 3 and costs 2 life', () => {
    const { state: s } = playNew(newGame(), 0, 'diamond');
    expect(s.players[0].currency).toBe(3);
    expect(s.players[0].life).toBe(18);
  });

  it('Diamond can kill its player (fixes A11)', () => {
    const { state: s } = playNew(withPlayer(newGame(), 0, { life: 2 }), 0, 'diamond');
    expect(s.status).toEqual({ kind: 'finished', winner: 1, reason: 'life' });
  });
});

describe('leaders', () => {
  /** Ends player 0's turn and player 1's, back to player 0. */
  const fullRound = (s: GameState) =>
    act(act(s, { type: 'endTurn', player: 0 }), { type: 'endTurn', player: 1 });

  it('Marcus Aurelius gives an extra free refresh each turn', () => {
    const [s] = setLeader(newGame(), 0, 'marcus-aurelius');
    expect(fullRound(s).players[0].freeRefreshes).toBe(2);
  });

  it('Cleopatra gains 1 life at the start of your turn', () => {
    const [s] = setLeader(newGame(), 0, 'cleopatra');
    expect(fullRound(s).players[0].life).toBe(21);
  });

  it('Julius Caesar: just before combat resolves, you may give a creature +1/+1', () => {
    const [s0] = setLeader(newGame(), 0, 'julius-caesar');
    const { state, named } = playCombat(s0, [{ p: 0, card: 'horseman', as: 'horse' }]);
    const horse = named.horse!;
    let s = act(state, { type: 'pass', player: 1 });
    s = act(s, { type: 'pass', player: 0 });
    expect(s.pending.decision).toMatchObject({ player: 0, prompt: 'julius-caesar.boost', max: 1 });
    s = decide(s, { cards: [horse] }).state;
    expect(s.players[1].life).toBe(20 - 4);
  });

  it('Julius Caesar also works when you defend', () => {
    let [s] = setLeader(newGame(), 1, 'julius-caesar');
    s = playCombat(s, [{ p: 0, card: 'horseman' }]).state;
    s = act(s, { type: 'pass', player: 1 });
    s = act(s, { type: 'pass', player: 0 });
    expect(s.pending.decision?.player).toBe(1);
  });

  it('Alexander draws a card when you play a support', () => {
    let [s] = setLeader(newGame(), 0, 'alexander');
    s = withDeck(s, 0, 3);
    const before = s.players[0].hand.length;
    s = playNew(s, 0, 'blacksmith').state;
    expect(s.players[0].hand.length).toBe(before + 1);
  });

  it('Osama Bin Laden adds 1 to damage you deal to your opponent', () => {
    const [s] = setLeader(newGame(), 0, 'osama-bin-laden');
    expect(playNew(s, 0, 'artillery').state.players[1].life).toBe(20 - 6);
    // Not to yourself: Sacrifice still costs exactly 4.
    expect(playNew(s, 0, 'sacrifice').state.players[0].life).toBe(16);
  });

  it('Thomas Aquinas gains 3 life when you buy a card', () => {
    let [s] = setLeader(newGame(), 0, 'thomas-aquinas');
    s = withPlayer(s, 0, { currency: 3 });
    expect(act(s, { type: 'buyBasic', player: 0, cardId: 'silver' }).players[0].life).toBe(23);
  });

  it('Charlemagne: the second creature you attack with cannot be blocked', () => {
    let [s] = setLeader(newGame(), 0, 'charlemagne');
    const { state, named } = playCombat(s, [
      { p: 0, card: 'swordsman', as: 'first' },
      { p: 0, card: 'horseman', as: 'second' },
    ]);
    s = state;
    expect(s.combat!.cardState[named.second!]?.unblockable).toBe(true);
    const [s1, blocker] = give(s, 1, 'knight');
    expect(
      rejected(s1, { type: 'playCard', player: 1, iid: blocker, target: named.second! }),
    ).toMatch(/can't be blocked/);
  });

  it('Charlemagne does not make a taunt creature unblockable', () => {
    const [s0] = setLeader(newGame(), 0, 'charlemagne');
    const { state: s, named } = playCombat(s0, [
      { p: 0, card: 'swordsman' },
      { p: 0, card: 'champion', as: 'champ' },
    ]);
    expect(s.combat!.cardState[named.champ!]?.unblockable).toBeUndefined();
  });

  it('Gandhi: when you are attacked, gain 2 life and draw a card', () => {
    let [s] = setLeader(newGame(), 1, 'gandhi');
    s = withDeck(s, 1, 2);
    s = playCombat(s, [{ p: 0, card: 'swordsman' }]).state;
    expect(s.players[1].life).toBe(22);
    expect(s.players[1].hand).toHaveLength(5);
  });

  it('Adam Smith puts bought currency into your hand', () => {
    let [s] = setLeader(newGame(), 0, 'adam-smith');
    s = withPlayer(s, 0, { currency: 9 });
    s = act(s, { type: 'buyBasic', player: 0, cardId: 'gold' });
    expect(handDefs(s, 0)).toContain('gold');
    expect(s.players[0].discard).toEqual([]);
  });

  it('Moses draws an extra card at the end of your turn', () => {
    let [s] = setLeader(newGame(), 0, 'moses');
    s = withDeck(s, 0, 6);
    s = { ...s, turnNumber: 3 };
    expect(act(s, { type: 'endTurn', player: 0 }).players[0].hand).toHaveLength(4 + 4);
  });

  it('Socrates draws one more whenever a card effect makes you draw', () => {
    let [s] = setLeader(newGame(), 0, 'socrates');
    s = withDeck(s, 0, 5);
    expect(playNew(s, 0, 'university').state.players[0].hand).toHaveLength(4 + 3);
  });

  it('Genghis Khan gives your cavalry +2/+1', () => {
    const [s0] = setLeader(newGame(), 0, 'genghis-khan');
    const { state: s, named } = playCombat(s0, [{ p: 0, card: 'horseman', as: 'h' }]);
    expect([powerOf(s, named.h!), defenseOf(s, named.h!)]).toEqual([5, 3]);
  });

  it('Napoleon gives your creatures +2 power', () => {
    const [s0] = setLeader(newGame(), 0, 'napoleon');
    const { state: s, named } = playCombat(s0, [
      { p: 0, card: 'swordsman', as: 'mine' },
      { p: 1, card: 'swordsman', target: 0, as: 'theirs' },
    ]);
    expect(powerOf(s, named.mine!)).toBe(4);
    expect(powerOf(s, named.theirs!)).toBe(2);
  });

  it('Albert Einstein may resolve a cheap action twice', () => {
    const [s0] = setLeader(newGame(), 0, 'albert-einstein');
    let { state: s } = playNew(s0, 0, 'well');
    expect(s.pending.decision?.prompt).toBe('albert-einstein.again');
    expect(decide(s, { options: ['yes'] }).state.players[0].life).toBe(24);
    expect(decide(s, { options: ['no'] }).state.players[0].life).toBe(22);
    // Not for actions costing more than 4.
    s = playNew(s0, 0, 'university').state;
    expect(s.pending.decision).toBeNull();
  });

  it('Albert Einstein re-runs an action including its choices', () => {
    let [s] = setLeader(newGame(), 0, 'albert-einstein');
    s = playNew(s, 0, 'reason').state;
    s = decide(s, { options: ['silver'] }).state;
    s = decide(s, { options: ['yes'] }).state;
    expect(s.pending.decision?.prompt).toBe('reason.apply');
    s = decide(s, { options: ['silver'] }).state;
    expect(defsOf(s, s.players[0].discard)).toEqual(['silver', 'silver']);
  });

  it('Victoria puts every card you buy into your hand', () => {
    let [s] = setLeader(newGame(), 0, 'victoria');
    s = withPlayer(s, 0, { currency: 9 });
    const iid = s.players[0].shop[0]!;
    s = act(s, { type: 'buyShopCard', player: 0, iid });
    expect(s.players[0].hand).toContain(iid);
  });

  it('Joan of Arc gives your defending creatures +5 power (fixes A2)', () => {
    const [s0] = setLeader(newGame(), 1, 'joan-of-arc');
    const { state: s, named } = playCombat(s0, [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'swordsman', target: 0, as: 'b' },
    ]);
    expect(powerOf(s, named.b!)).toBe(7);
    expect(laneOutcome(s, named.k!).blocked).toBe(true); // knight defense 3 <= 7
  });

  it('Elizabeth draws a card when you play an action', () => {
    let [s] = setLeader(newGame(), 0, 'elizabeth');
    s = withDeck(s, 0, 2);
    expect(playNew(s, 0, 'well').state.players[0].hand).toHaveLength(5);
  });

  it('Beethoven: cards in your shop cost 2 less, computed (fixes A5)', () => {
    const [s] = setLeader(newGame(), 0, 'beethoven');
    const iid = s.players[0].shop[0]!;
    expect(costOf(s, iid)).toBe(0); // 2-cost card
    const bought = act(s, { type: 'buyShopCard', player: 0, iid });
    // The card's own cost is untouched once it leaves the shop.
    expect(costOf(bought, iid)).toBe(2);
    // The opponent's shop is unaffected.
    expect(costOf(s, s.players[1].shop[0]!)).toBe(2);
  });

  it('Eva: worshipping 10 times for 5 currency each wins the game', () => {
    let [s, eva] = setLeader(newGame(), 0, 'eva');
    s = withPlayer(s, 0, { currency: 50 });
    for (let i = 0; i < 9; i++) s = act(s, { type: 'worship', player: 0 });
    expect(s.cards[eva]!.counters).toBe(9);
    s = act(s, { type: 'worship', player: 0 });
    expect(s.status).toEqual({ kind: 'finished', winner: 0, reason: 'alternateWin' });
  });

  it('worship needs Eva and 5 currency', () => {
    const s = withPlayer(newGame(), 0, { currency: 50 });
    expect(rejected(s, { type: 'worship', player: 0 })).toMatch(/cannot be worshipped/);
    const [s2] = setLeader(withPlayer(newGame(), 0, { currency: 4 }), 0, 'eva');
    expect(rejected(s2, { type: 'worship', player: 0 })).toMatch(/Not enough/);
  });
});

describe('actions', () => {
  it('Trade: discarding currency draws two', () => {
    let s = withDeck(newGame(), 0, 3);
    s = playNew(s, 0, 'trade').state;
    s = decide(s, { cards: [s.players[0].hand[0]!] }).state; // a Silver
    expect(s.players[0].hand).toHaveLength(3 + 2);
  });

  it('Trade: discarding anything else gains a Silver', () => {
    const [s0, well] = give(newGame(), 0, 'well');
    let s = playNew(s0, 0, 'trade').state;
    s = decide(s, { cards: [well] }).state;
    expect(defsOf(s, s.players[0].discard)).toEqual(['well', 'silver']);
  });

  it('Trade needs another card in hand', () => {
    const s = withPlayer(newGame(), 0, { hand: [] });
    const [s1, trade] = give(s, 0, 'trade');
    expect(rejected(s1, { type: 'playCard', player: 0, iid: trade })).toMatch(/another card/);
  });

  it('Market: look at the top 5 of any pile, bottom some, then you may refresh', () => {
    let { state: s } = playNew(newGame(), 0, 'market');
    // Any pile, whatever your shop level.
    expect(s.pending.decision?.options).toEqual(['2', '3', '4', '5', '6', '7']);
    s = decide(s, { options: ['2'] }).state;
    const top5 = s.shopPiles[2].slice(0, 5);
    expect(s.pending.decision?.cards).toEqual(top5);
    s = decide(s, { cards: [top5[0]!, top5[1]!] }).state;
    expect(s.shopPiles[2].slice(-2)).toEqual([top5[0], top5[1]]);
    // A normal refresh, from a pile at or below your shop level, or none.
    expect(s.pending.decision).toMatchObject({ prompt: 'market.refresh', options: ['no', '2'] });
    const shop = s.players[0].shop;
    expect(decide(s, { options: ['no'] }).state.players[0].shop).toEqual(shop);
    s = decide(s, { options: ['2'] }).state;
    expect(s.players[0].shop).toEqual(top5.slice(2, 5));
  });

  it('Market can look at a pile above your shop level', () => {
    let { state: s } = playNew(newGame(), 0, 'market');
    s = decide(s, { options: ['7'] }).state;
    expect(s.pending.decision?.cards).toEqual(s.shopPiles[7].slice(0, 5));
  });

  it('Well gains 2 life', () => {
    expect(playNew(newGame(), 0, 'well').state.players[0].life).toBe(22);
  });

  it('Recall puts a card from your discard pile into your hand', () => {
    let [s, ids] = giveMany(newGame(), 0, ['knight'], 'discard');
    s = playNew(s, 0, 'recall').state;
    s = decide(s, { cards: ids }).state;
    expect(s.players[0].hand).toContain(ids[0]);
  });

  it('Recall needs a non-empty discard pile', () => {
    const [s, recall] = give(newGame(), 0, 'recall');
    expect(rejected(s, { type: 'playCard', player: 0, iid: recall })).toMatch(
      /discard pile is empty/,
    );
  });

  it('Sacrifice deals 2 and costs you 4', () => {
    const { state: s } = playNew(newGame(), 0, 'sacrifice');
    expect([s.players[0].life, s.players[1].life]).toEqual([16, 18]);
  });

  it('Sacrifice that would kill both players wins it for the attacker (damage first)', () => {
    let s = withPlayer(newGame(), 0, { life: 4 });
    s = withPlayer(s, 1, { life: 2 });
    expect(playNew(s, 0, 'sacrifice').state.status).toMatchObject({ winner: 0 });
  });

  it('Merchant: cards in your shop cost 1 less this turn', () => {
    const { state: s } = playNew(newGame(), 0, 'merchant');
    const iid = s.players[0].shop[0]!;
    expect(costOf(s, iid)).toBe(1);
    const next = act(act(s, { type: 'endTurn', player: 0 }), { type: 'endTurn', player: 1 });
    expect(costOf(next, iid)).toBe(2);
  });

  it('Spy: look at the hand, pick a non-currency card for them to discard', () => {
    let [s, ids] = giveMany(newGame(), 1, ['knight']);
    s = playNew(s, 0, 'spy').state;
    const d = s.pending.decision!;
    expect(d.cards).toEqual(ids); // Silvers are revealed but not choosable
    expect(d.revealed).toHaveLength(5);
    expect(viewFor(s, 0).decision?.revealed).toHaveLength(5);
    expect(viewFor(s, 1).decision?.revealed).toBeNull();
    s = decide(s, { cards: ids }).state;
    expect(s.players[1].discard).toEqual(ids);
  });

  it('Reason: gain a Silver or draw two', () => {
    let s = withDeck(newGame(), 0, 3);
    s = playNew(s, 0, 'reason').state;
    expect(decide(s, { options: ['draw'] }).state.players[0].hand).toHaveLength(6);
    const silver = decide(s, { options: ['silver'] }).state;
    expect(defsOf(silver, silver.players[0].discard)).toEqual(['silver']);
  });

  it('Breakthrough sets your shop level for the turn and exiles itself', () => {
    let iid: number;
    let s: GameState;
    ({ state: s, iid } = playNew(newGame(), 0, 'breakthrough'));
    s = decide(s, { options: ['6'] }).state;
    expect(effectiveShopLevel(s, 0)).toBe(6);
    expect(s.exile).toContain(iid);
    expect(applyAction(s, { type: 'refreshShop', player: 0, tier: 6, payment: 'free' }).ok).toBe(
      true,
    );
    const next = act(s, { type: 'endTurn', player: 0 });
    expect(effectiveShopLevel(next, 0)).toBe(2);
  });

  it('Raid deals 2, and discarding cavalry draws two', () => {
    let s = withDeck(newGame(), 0, 3);
    let horse: number;
    [s, horse] = give(s, 0, 'horseman');
    s = playNew(s, 0, 'raid').state;
    expect(s.players[1].life).toBe(18);
    expect(s.pending.decision?.cards).toEqual([horse]);
    s = decide(s, { cards: [horse] }).state;
    expect(s.players[0].hand).toHaveLength(4 + 2);
  });

  it('Reform exiles a card from hand and draws three', () => {
    let s = withDeck(newGame(), 0, 3);
    s = playNew(s, 0, 'reform').state;
    const exiled = s.players[0].hand[0]!;
    s = decide(s, { cards: [exiled] }).state;
    expect(s.exile).toContain(exiled);
    expect(s.players[0].hand).toHaveLength(3 + 3);
  });

  it('Upgrade exiles a non-currency card, then gains a card from your shop', () => {
    let well: number;
    let s: GameState;
    [s, well] = give(newGame(), 0, 'well');
    s = playNew(s, 0, 'upgrade').state;
    expect(s.pending.decision?.cards).toEqual([well]);
    s = decide(s, { cards: [well] }).state;
    const pick = s.players[0].shop[0]!;
    s = decide(s, { cards: [pick] }).state;
    expect(s.exile).toContain(well);
    expect(s.players[0].discard).toEqual([pick]);
    expect(s.cards[pick]!.owner).toBe(0);
  });

  it('Upgrade needs a non-currency card in hand', () => {
    const [s, up] = give(newGame(), 0, 'upgrade');
    expect(rejected(s, { type: 'playCard', player: 0, iid: up })).toMatch(/non-currency/);
  });

  it('Chapel exiles at least two cards and gains a Gold', () => {
    let { state: s } = playNew(newGame(), 0, 'chapel');
    expect(s.pending.decision).toMatchObject({ min: 2, max: 4 });
    const [a, b] = s.players[0].hand as [number, number];
    s = decide(s, { cards: [a, b] }).state;
    expect(s.exile).toEqual(expect.arrayContaining([a, b]));
    expect(defsOf(s, s.players[0].discard)).toEqual(['gold']);
  });

  it('University gains 2 life and draws two', () => {
    const { state: s } = playNew(withDeck(newGame(), 0, 2), 0, 'university');
    expect(s.players[0].life).toBe(22);
    expect(s.players[0].hand).toHaveLength(6);
  });

  it('Redeploy returns up to two non-legendary creatures from your discard', () => {
    let [s, ids] = giveMany(newGame(), 0, ['knight', 'dragon', 'swordsman'], 'discard');
    s = playNew(s, 0, 'redeploy').state;
    expect(s.pending.decision?.cards).toEqual([ids[0], ids[2]]);
    s = decide(s, { cards: [ids[0]!, ids[2]!] }).state;
    expect(defsOf(s, s.players[0].discard)).toEqual(['dragon']);
  });

  it('Library: may discard the top card, then draw three', () => {
    let [s, ids] = giveMany(newGame(), 0, ['knight', 'well', 'well', 'well'], 'deck');
    s = playNew(s, 0, 'library').state;
    expect(s.pending.decision?.cards).toEqual([ids[0]]);
    expect(viewFor(s, 1).cards[ids[0]!]).toBeUndefined(); // the opponent doesn't see it
    s = decide(s, { cards: [ids[0]!] }).state;
    expect(s.players[0].discard).toEqual([ids[0]]);
    expect(handDefs(s, 0).filter((d) => d === 'well')).toHaveLength(3);
  });

  it('Alchemy exiles a card, then gains 1 life per card in hand', () => {
    let { state: s } = playNew(newGame(), 0, 'alchemy');
    s = decide(s, { cards: [s.players[0].hand[0]!] }).state;
    expect(s.players[0].life).toBe(20 + 3);
  });

  it('Artillery deals 5', () => {
    expect(playNew(newGame(), 0, 'artillery').state.players[1].life).toBe(15);
  });

  it('Fires of industry draws to 7, discarding currency drawn', () => {
    let s = withPlayer(newGame(), 0, { hand: [] });
    s = giveMany(
      s,
      0,
      ['silver', 'well', 'gold', 'well', 'knight', 'well', 'well', 'well', 'well'],
      'deck',
    )[0];
    s = playNew(s, 0, 'fires-of-industry').state;
    expect(handDefs(s, 0)).toEqual(['well', 'well', 'knight', 'well', 'well', 'well', 'well']);
    expect(defsOf(s, s.players[0].discard)).toEqual(['silver', 'gold']);
  });

  it('Fires of industry stops when only currency is left', () => {
    let s = withPlayer(newGame(), 0, { hand: [] });
    s = giveMany(s, 0, ['silver', 'silver'], 'deck')[0];
    s = playNew(s, 0, 'fires-of-industry').state;
    expect(s.players[0].hand).toEqual([]);
  });

  it('Free trade lets you buy from shop discard piles at or below your level', () => {
    let s = act(newGame(), { type: 'refreshShop', player: 0, tier: 2, payment: 'free' });
    const discarded = s.shopDiscards[2][0]!;
    s = withPlayer(s, 0, { currency: 5 });
    expect(rejected(s, { type: 'buyFromShopDiscard', player: 0, iid: discarded })).toMatch(
      /Free trade/,
    );
    s = playNew(s, 0, 'free-trade').state;
    expect(getLegalActions(s, 0)).toContainEqual({
      type: 'buyFromShopDiscard',
      player: 0,
      iid: discarded,
    });
    s = act(s, { type: 'buyFromShopDiscard', player: 0, iid: discarded });
    expect(s.players[0].discard).toContain(discarded);
    expect(s.shopDiscards[2]).not.toContain(discarded);
    expect(s.players[0].currency).toBe(5 - getCardDef(s.cards[discarded]!.defId).cost!);
  });
});
