import { describe, expect, it } from 'vitest';
import type { GameState } from '../src';
import { defenseOf, hasKeyword, laneOutcome, playTargets, powerOf, viewFor } from '../src';
import {
  act,
  decide,
  defsOf,
  expectCardsConserved,
  expectCombatConsistent,
  give,
  giveMany,
  handDefs,
  newGame,
  playCombat,
  playNew,
  rejected,
  resolveCombat,
  setLeader,
  withPlayer,
} from './helpers';

// Creatures and supports. Player 0 attacks, player 1 defends.

const withDeck = (s: GameState, p: 0 | 1, n: number) =>
  giveMany(s, p, Array(n).fill('well'), 'deck')[0];

describe('creatures', () => {
  it('vanilla creatures have their printed stats', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'a' },
      { p: 0, card: 'horseman', as: 'b' },
      { p: 0, card: 'knight', as: 'c' },
    ]);
    expect([named.a, named.b, named.c].map((i) => [powerOf(s, i!), defenseOf(s, i!)])).toEqual([
      [2, 2],
      [3, 2],
      [4, 4],
    ]);
  });

  it('Thief: if it dealt damage, you draw a card', () => {
    const { state: s } = playCombat(withDeck(newGame(), 0, 2), [{ p: 0, card: 'thief' }]);
    const after = resolveCombat(s).state;
    expect(after.players[1].life).toBe(19);
    expect(after.players[0].hand).toHaveLength(5);
  });

  it('Thief and Charm trigger in the same step, last in first out: Charm steals it before it draws', () => {
    const { state: s, named } = playCombat(withDeck(newGame(), 0, 2), [
      { p: 0, card: 'thief', as: 't' },
      { p: 1, card: 'charm', target: 't' },
    ]);
    const after = resolveCombat(s).state;
    expect(after.players[1].discard).toContain(named.t); // stolen first (Charm came into play last)
    expect(after.players[0].hand).toHaveLength(4); // so the Thief no longer draws
  });

  it('Thief draws nothing when blocked', () => {
    const { state: s } = playCombat(withDeck(newGame(), 0, 2), [
      { p: 0, card: 'thief', as: 't' },
      { p: 1, card: 'swordsman', target: 't' },
    ]);
    expect(resolveCombat(s).state.players[0].hand).toHaveLength(4);
  });

  it('Squire may give another creature +1/+1', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 0, card: 'squire', as: 'sq', decide: { cards: ['sw'] } },
    ]);
    expect(powerOf(s, named.sw!)).toBe(3);
    expect(defenseOf(s, named.sw!)).toBe(3);
  });

  it('Squire cannot target itself', () => {
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    const [s1, squire] = give(act(s, { type: 'pass', player: 1 }), 0, 'squire');
    const s2 = act(s1, { type: 'playCard', player: 0, iid: squire });
    expect(s2.pending.decision?.cards).not.toContain(squire);
  });

  it("Scout reveals the opponent's hand to its player only", () => {
    const [s0] = give(newGame(), 0, 'scout');
    const s = act(s0, { type: 'playCard', player: 0, iid: s0.players[0].hand.at(-1)! });
    expect(s.pending.decision).toMatchObject({ options: ['ok'], revealed: s.players[1].hand });
    expect(viewFor(s, 0).decision?.revealed).toEqual(s.players[1].hand);
    expect(viewFor(s, 1).decision?.revealed).toBeNull();
  });

  it('Eager recruit has +1/+1 for each friendly support affecting it', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'eager-recruit', as: 't' },
      { p: 0, card: 'rage', target: 't' }, // attached
      { p: 0, card: 'valor' }, // in play, applies to it
      { p: 1, card: 'charm', target: 't' }, // an enemy's: not counted
      { p: 1, card: 'volley' }, // an enemy's: not counted
    ]);
    // 1/2, +3 (Rage), +2/+2 (Valor), -1 health (Volley), +2/+2 for Rage and Valor.
    expect([powerOf(s, named.t!), defenseOf(s, named.t!)]).toEqual([8, 5]);
  });

  it("Crow may discard a currency card for +X power, X being the currency's value", () => {
    const [s0, gold] = give(newGame(), 0, 'gold');
    const { state: s, named } = playCombat(s0, [
      { p: 0, card: 'crow', as: 'c', decide: { cards: [gold] } },
    ]);
    expect(s.players[0].discard).toContain(gold);
    expect(powerOf(s, named.c!)).toBe(3); // 1 + Gold 2
    expect(resolveCombat(s).state.players[1].life).toBe(17);
  });

  it('Crow only offers currency cards, and may discard nothing', () => {
    let [s, ids] = giveMany(newGame(), 0, ['alms', 'knight']);
    s = withPlayer(s, 1, { shopLevel: 4 });
    const [s1, crow] = give(s, 0, 'crow');
    s = act(s1, { type: 'playCard', player: 0, iid: crow });
    expect(s.pending.decision).toMatchObject({ prompt: 'crow.discard', min: 0, max: 1 });
    expect(s.pending.decision?.cards).toContain(ids[0]);
    expect(s.pending.decision?.cards).not.toContain(ids[1]);
    expect(powerOf(decide(s, { cards: [ids[0]!] }).state, crow)).toBe(4); // 1 + Alms (4 - 2 + 1)
    expect(powerOf(decide(s, { cards: [] }).state, crow)).toBe(1);
  });

  it('Archer: an unblocked Archer hits twice; a blocked one still hits once', () => {
    const unblocked = playCombat(newGame(), [{ p: 0, card: 'archer' }]).state;
    expect(resolveCombat(unblocked).state.players[1].life).toBe(18);
    const blocked = playCombat(newGame(), [
      { p: 0, card: 'archer' },
      { p: 1, card: 'swordsman', target: 0 },
    ]).state;
    expect(resolveCombat(blocked).state.players[1].life).toBe(19);
  });

  it('Pikeman gets +2/+2 when it fights cavalry', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'horseman', as: 'h' },
      { p: 1, card: 'pikeman', target: 0 },
    ]);
    expect(laneOutcome(s, named.h!)).toMatchObject({
      blockPower: 4,
      blockDefense: 5,
      blocked: true,
    });
    const vsInfantry = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 1, card: 'pikeman', target: 0 },
    ]);
    expect(laneOutcome(vsInfantry.state, vsInfantry.named.sw!)).toMatchObject({
      blockPower: 2,
      blockDefense: 3,
    });
    // Attacking too, once however many cavalry block it.
    const attacking = playCombat(newGame(), [
      { p: 0, card: 'pikeman', as: 'pk' },
      { p: 1, card: 'horseman', target: 0 },
      { p: 1, card: 'scout', target: 0 },
    ]);
    expect(laneOutcome(attacking.state, attacking.named.pk!)).toMatchObject({
      power: 4,
      defense: 5,
    });
  });

  it('Hero gets +1/+1 for each other creature you have in play', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman' },
      { p: 0, card: 'horseman' },
      { p: 0, card: 'hero', as: 'hero' },
    ]);
    expect([powerOf(s, named.hero!), defenseOf(s, named.hero!)]).toEqual([3, 3]);
  });

  it('Captain gives your infantry +1/+1', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'inf' },
      { p: 0, card: 'horseman', as: 'cav' },
      { p: 0, card: 'captain', as: 'cap' },
    ]);
    expect([powerOf(s, named.inf!), defenseOf(s, named.inf!)]).toEqual([3, 3]);
    expect(powerOf(s, named.cav!)).toBe(3);
    expect(powerOf(s, named.cap!)).toBe(1); // Captain itself isn't infantry
  });

  it('Springald may give another unit -2 health, which can kill it', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 1, card: 'springald', target: 0, decide: { cards: ['sw'] } },
    ]);
    expect(s.players[0].played).toContain(named.sw); // a dead attacker counts as played
    expect(s.combat!.attackers).toEqual([named.k]);
  });

  it('Springald offers any other unit, and can weaken without killing', () => {
    let { state: s, named } = playCombat(newGame(), [{ p: 0, card: 'knight', as: 'k' }]);
    s = act(s, { type: 'pass', player: 1 });
    const [s1, sc] = give(s, 0, 'springald');
    const s2 = act(s1, { type: 'playCard', player: 0, iid: sc });
    expect(s2.pending.decision).toMatchObject({ cards: [named.k], min: 0, max: 1 });
    expect(defenseOf(decide(s2, { cards: [named.k!] }).state, named.k!)).toBe(2);
  });

  it("Falcon: the opponent's support cards don't affect it; your own do", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'falcon', as: 'f' },
      { p: 1, card: 'wall' }, // attacking units -2 power
      { p: 1, card: 'volley' }, // the opponent's units -1 health
      { p: 1, card: 'castle' }, // prevents damage from attacking non-siege units
      { p: 0, card: 'blacksmith' }, // your units +1 power
    ]);
    expect([powerOf(s, named.f!), defenseOf(s, named.f!)]).toEqual([3, 2]);
    expect(laneOutcome(s, named.f!)).toMatchObject({ prevented: false, damage: 3 });
  });

  it("Falcon can't be chosen or attached to by the opponent's support cards", () => {
    let { state: s, named } = playCombat(newGame(), [{ p: 0, card: 'falcon', as: 'f' }]);
    for (const card of ['snipe', 'rout']) {
      const [s1, iid] = give(s, 1, card);
      expect(rejected(s1, { type: 'playCard', player: 1, iid })).toMatch(/no unit/);
    }
    const [s1, charm] = give(s, 1, 'charm');
    expect(playTargets(s1, 1, charm)).toEqual([]);
    // Your own supports still can.
    s = act(s, { type: 'pass', player: 1 });
    const [s2, rage] = give(s, 0, 'rage');
    expect(playTargets(s2, 0, rage)).toEqual([named.f]);
  });

  it('Crossbowman deals 2 when it attacks, not when it blocks', () => {
    expect(playCombat(newGame(), [{ p: 0, card: 'crossbowman' }]).state.players[1].life).toBe(18);
    const blocking = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 1, card: 'crossbowman', target: 0 },
    ]).state;
    expect(blocking.players[0].life).toBe(20);
    // Castle stops it: damage from an attacking non-siege unit.
    const castled = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 1, card: 'castle' },
      { p: 0, card: 'crossbowman' },
    ]).state;
    expect(castled.players[1].life).toBe(20);
  });

  it("Paladin can't be blocked by units with less than 3 base health", () => {
    const { state: s, named } = playCombat(newGame(), [{ p: 0, card: 'paladin', as: 'pal' }]);
    const canBlock = (card: string) => {
      const [s1, b] = give(s, 1, card);
      return playTargets(s1, 1, b).includes(named.pal!);
    };
    expect(canBlock('swordsman')).toBe(false); // 2 health
    expect(canBlock('horseman')).toBe(false); // 2 health
    expect(canBlock('pikeman')).toBe(true); // 3 health
    expect(canBlock('knight')).toBe(true);
    expectCombatConsistent(s);
  });

  it('Eagle may discard a support in play', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman' },
      { p: 1, card: 'wall', as: 'wall' },
      { p: 0, card: 'eagle', decide: { cards: ['wall'] } },
    ]);
    expect(s.players[1].discard).toContain(named.wall);
  });

  it('Storyteller may return a legendary creature from your discard to hand', () => {
    const [s0, ids] = giveMany(newGame(), 0, ['dragon', 'knight'], 'discard');
    const { state: s } = playCombat(s0, [
      { p: 0, card: 'storyteller', decide: { cards: [ids[0]!] } },
    ]);
    expect(s.players[0].hand).toContain(ids[0]);
    expect(s.players[0].discard).toEqual([ids[1]]);
  });

  it('Storyteller has +2/+2 for each legendary unit you have in play', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'storyteller', as: 'st' },
      { p: 0, card: 'dragon' },
      { p: 0, card: 'pegasus' },
      // The opponent's legendary units don't count.
      { p: 1, card: 'tree-of-life', target: 0 },
    ]);
    expect([powerOf(s, named.st!), defenseOf(s, named.st!)]).toEqual([5, 5]);
  });

  it("Tree of life: blocking successfully gains life equal to the blocked unit's power", () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'dragon' },
      { p: 1, card: 'tree-of-life', target: 0 }, // can block flyers
    ]);
    expect(laneOutcome(s, s.combat!.attackers[0]!).blocked).toBe(true);
    expect(s.players[1].life).toBe(20); // not yet: when the lane resolves
    expect(resolveCombat(s).state.players[1].life).toBe(26); // Dragon has 6 power.
  });

  it('Tree of life gains nothing when it shares the block', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 1, card: 'tree-of-life', target: 0 },
      { p: 1, card: 'swordsman', target: 0 },
    ]);
    expect(laneOutcome(s, s.combat!.attackers[0]!).blocked).toBe(true);
    expect(resolveCombat(s).state.players[1].life).toBe(20);
  });

  it('Tree of life gains its life when its lane resolves, before later lanes deal damage', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'dragon' },
      { p: 0, card: 'knight' },
      { p: 1, card: 'tree-of-life', target: 0 },
    ]);
    s.players[1].life = 4; // +6 from the blocked Dragon, then the Knight deals 4
    const after = resolveCombat(s).state;
    expect(after.status.kind).toBe('playing');
    expect(after.players[1].life).toBe(6);
  });

  it("Tree of life gains nothing when the attacker isn't blocked", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'tree-of-life', target: 0 },
      { p: 0, card: 'rage', target: 'k' },
      { p: 0, card: 'inspiration', target: 'k' }, // 10/5 against 1/10
    ]);
    expect(laneOutcome(s, named.k!)).toMatchObject({ blocked: false, damage: 10 });
    expect(resolveCombat(s).state.players[1].life).toBe(10);
  });

  it('Pegasus gets +1/+1 for each other cavalry you have in play (fixes A9)', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'pegasus', as: 'peg' },
      { p: 0, card: 'horseman' },
      { p: 0, card: 'knight' },
      { p: 0, card: 'swordsman' },
    ]);
    expect([powerOf(s, named.peg!), defenseOf(s, named.peg!)]).toEqual([5, 5]);
  });

  it('Dragon draws a card', () => {
    const s0 = withDeck(newGame(), 0, 2);
    const { state: s } = playCombat(s0, [{ p: 0, card: 'dragon' }]);
    expect(s.players[0].hand).toHaveLength(5);
  });

  it('Dragon: its owner loses 3 life when they discard it from their hand, not from play', () => {
    const [s0, dragon] = give(newGame(), 0, 'dragon');
    let s = playNew(s0, 0, 'inn').state;
    s = decide(s, { cards: [dragon] }).state;
    expect(s.players[0].life).toBe(20 - 3 + 3); // Inn gains its 3 base health back
    // Not when "its owner discards it" from play.
    const { state: s1, named } = playCombat(newGame(), [
      { p: 0, card: 'dragon', as: 'd' },
      { p: 1, card: 'snipe', decide: { cards: ['d'] } },
    ]);
    expect(s1.players[0].discard).toContain(named.d);
    expect(s1.players[0].life).toBe(20);
    // Not when it goes to the discard pile after combat.
    const { state: s2 } = playCombat(newGame(), [
      { p: 0, card: 'swordsman' },
      { p: 1, card: 'dragon', target: 0 },
    ]);
    expect(resolveCombat(s2).state.players[1].life).toBe(20);
  });

  it('Pegasus is overwhelming', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'pegasus', as: 'p' },
      { p: 1, card: 'horseman', target: 0 },
    ]);
    // Blocked (health 3 <= Horseman's power 3), but overwhelms Horseman's 2 health by 1.
    expect(laneOutcome(s, named.p!)).toMatchObject({ blocked: true, damage: 1 });
  });

  it('The Messiah is a 3/5', () => {
    const { state: s, named } = playCombat(newGame(), [{ p: 0, card: 'the-messiah', as: 'm' }]);
    expect([powerOf(s, named.m!), defenseOf(s, named.m!)]).toEqual([3, 5]);
  });
});

describe('supports', () => {
  it('Siege engineers gives a siege creature +8 power', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'mangonel', as: 'c' },
      { p: 0, card: 'siege-engineers', target: 'c' },
    ]);
    expect(powerOf(s, named.c!)).toBe(13);
  });

  it('Devotion gains life equal to the unit power when combat resolves', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'devotion', target: 'k' },
    ]);
    expect(resolveCombat(s).state.players[0].life).toBe(24);
  });

  it('Devotion life comes before combat damage, so it can save the defender', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight' }, // 4 power, unblocked
      { p: 0, card: 'horseman', as: 'h' },
      { p: 1, card: 'swordsman', target: 'h', as: 'sw' }, // 2 power
      { p: 1, card: 'devotion', target: 'sw' },
    ]);
    s.players[1].life = 3;
    s.players[1].life = 3;
    const after = resolveCombat(s).state;
    expect(after.status.kind).toBe('playing');
    expect(after.players[1].life).toBe(1); // 3 + 2 - 4
  });

  it("Devotion can't attach to a siege unit", () => {
    const { state: s, named } = playCombat(newGame(), [{ p: 0, card: 'mangonel', as: 'm' }]);
    const [s1, dev] = give(act(s, { type: 'pass', player: 1 }), 0, 'devotion');
    expect(playTargets(s1, 0, dev)).not.toContain(named.m);
  });

  it('Monk has devotion, and so does the next unit its owner plays (only that one)', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'monk', as: 'monk' },
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'horseman', as: 'h' },
    ]);
    expect(hasKeyword(s, named.monk!, 'devotion')).toBe(true);
    expect(hasKeyword(s, named.k!, 'devotion')).toBe(true);
    expect(hasKeyword(s, named.h!, 'devotion')).toBe(false);
    expect(viewFor(s, 0).derived.creatures[named.k!]?.devotion).toBe(true);
    expect(resolveCombat(s).state.players[0].life).toBe(20 + 2 + 4);
  });

  it("Units fighting a Monk can't have devotion", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 0, card: 'devotion', target: 'sw' },
      { p: 1, card: 'monk', target: 'sw', as: 'monk' },
      { p: 1, card: 'monk', target: 'sw', as: 'monk2' },
    ]);
    expect(hasKeyword(s, named.sw!, 'devotion')).toBe(false);
    // Both Monks fight the Swordsman, which doesn't deny devotion, so they keep theirs.
    expect(hasKeyword(s, named.monk!, 'devotion')).toBe(true);
    const after = resolveCombat(s).state;
    expect(after.players[0].life).toBe(20);
    expect(after.players[1].life).toBe(24);
  });

  it('Monastery: your units have devotion and -1 power', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'monastery' },
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'swordsman', target: 'k', as: 'sw' },
    ]);
    expect(powerOf(s, named.k!)).toBe(3);
    expect(hasKeyword(s, named.k!, 'devotion')).toBe(true);
    expect(hasKeyword(s, named.sw!, 'devotion')).toBe(false);
    expect(resolveCombat(s).state.players[0].life).toBe(23);
  });

  it('Beethoven: just before combat resolves, you may give a non-siege unit devotion', () => {
    const [s0] = setLeader(newGame(), 0, 'beethoven');
    const { state: s, named } = playCombat(s0, [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'mangonel', as: 'm' },
    ]);
    let r = act(s, { type: 'pass', player: 1 });
    r = act(r, { type: 'pass', player: 0 });
    expect(r.pending.decision).toMatchObject({ prompt: 'beethoven.devote', cards: [named.k] });
    r = decide(r, { cards: [named.k!] }).state;
    expect(r.players[0].life).toBe(24);
  });

  it('Blacksmith gives your creatures +1 power', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'blacksmith' },
      { p: 0, card: 'swordsman', as: 'mine' },
      { p: 1, card: 'squire', target: 0, as: 'theirs' },
    ]);
    expect(powerOf(s, named.mine!)).toBe(3);
    expect(powerOf(s, named.theirs!)).toBe(1);
  });

  it("Rout returns a creature to its owner's hand; it can't be replayed this combat", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'rout', decide: { cards: ['k'] } },
    ]);
    expect(s.players[0].hand).toContain(named.k);
    expect(rejected(s, { type: 'playCard', player: 0, iid: named.k! })).toMatch(
      /again this combat/,
    );
    // Next turn it's playable again.
    const later = act(resolveCombat(s).state, { type: 'endTurn', player: 0 });
    expect(later.combat).toBeNull();
  });

  it('Rout needs a creature in play', () => {
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'blacksmith' }]);
    const [s1, rout] = give(s, 1, 'rout');
    expect(rejected(s1, { type: 'playCard', player: 1, iid: rout })).toMatch(/no unit/);
  });

  it('Wall gives attacking creatures -2 power', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'wall' },
    ]);
    expect(powerOf(s, named.k!)).toBe(2);
  });

  it('Wall can take power below 0: modifiers add up, and combat counts at least 0', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'archer', as: 'a' }, // 1 power
      { p: 1, card: 'wall' }, // -2: -1 in total, so 0
    ]);
    expect(powerOf(s, named.a!)).toBe(0);
    expect(laneOutcome(s, named.a!).power).toBe(0);
    expect(viewFor(s, 1).derived.creatures[named.a!]!.power).toBe(0);
    // A +3 buff on top makes 2 (-1 + 3), not 3.
    const { state: s2, named: n2 } = playCombat(newGame(), [
      { p: 0, card: 'archer', as: 'a' },
      { p: 1, card: 'wall' },
      { p: 0, card: 'rage', target: 'a' },
    ]);
    expect(powerOf(s2, n2.a!)).toBe(2);
  });

  it("a blocker weakened below 0 power doesn't reduce the other blockers' power", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'tree-of-life', target: 0, as: 't' }, // 1 power, legendary
      { p: 0, card: 'wisdom', decide: { options: ['legendary', 'draw'] } }, // legendary -4/-4
      { p: 1, card: 'pikeman', target: 0 }, // 2 power, +2 against cavalry
    ]);
    expect(powerOf(s, named.t!)).toBe(0);
    expect(laneOutcome(s, named.k!).blockPower).toBe(4);
  });

  it('Demolish discards a support', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'valor', as: 'v' },
      { p: 1, card: 'demolish', decide: { cards: ['v'] } },
    ]);
    expect(s.players[0].discard).toContain(named.v);
  });

  it('Vigilance gives +2/+2 and returns the creature to your hand after combat', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 0, card: 'vigilance', target: 'sw', as: 'vig' },
    ]);
    expect(powerOf(s, named.sw!)).toBe(4);
    const after = resolveCombat(s).state;
    expect(after.players[0].hand).toContain(named.sw);
    expect(after.players[0].played).toContain(named.vig);
    expect(after.players[1].life).toBe(16);
  });

  it('Vigilance returns the creature at cleanup: Archer still deals damage', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'archer', as: 'a' },
      { p: 0, card: 'vigilance', target: 'a' },
    ]);
    const after = resolveCombat(s).state;
    // 3 power (1 + 2): 3 combat damage, and 3 from Archer as combat resolves.
    expect(after.players[1].life).toBe(14);
    expect(after.players[0].hand).toContain(named.a);
    expectCardsConserved(after);
  });

  it('Imitate attacks as a copy of a unit, then is Imitate again after combat', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'inspiration', target: 'k' },
      { p: 0, card: 'copy', as: 'im', decide: { cards: ['k'] } },
    ]);
    const im = named.im!;
    expect(s.combat!.attackers).toEqual([named.k, im]);
    expect(s.cards[im]).toMatchObject({ defId: 'knight', printedId: 'copy' });
    // Only the unit itself is copied, not what's attached to it.
    expect([powerOf(s, im), defenseOf(s, im)]).toEqual([4, 4]);
    const after = resolveCombat(s).state;
    expect(after.players[1].life).toBe(20 - 7 - 4);
    expect(after.players[0].played).toContain(im);
    expect(after.cards[im]).toEqual({ iid: im, defId: 'copy', owner: 0 });
    expectCardsConserved(after);
  });

  it("Imitate can copy an enemy unit, and the copy's play effect happens", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 1, card: 'crossbowman', target: 0, as: 'cb' },
      { p: 0, card: 'copy', as: 'im', decide: { cards: ['cb'] } },
    ]);
    expect(s.combat!.attackers).toContain(named.im);
    // Crossbowman deals 2 when it attacks: the blocking one didn't, the attacking copy did.
    expect(s.players[1].life).toBe(18);
  });

  it('the defender blocks with Imitate: first the unit to copy, then the attacker', () => {
    let { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'swordsman', as: 'sw' },
    ]);
    const [s1, im] = give(s, 1, 'copy');
    s = act(s1, { type: 'playCard', player: 1, iid: im });
    expect(s.pending.decision).toMatchObject({ prompt: 'copy.copy' });
    s = decide(s, { cards: [named.k!] }).state;
    expect(s.pending.decision).toMatchObject({
      prompt: 'copy.block',
      cards: [named.k, named.sw],
    });
    s = decide(s, { cards: [named.sw!] }).state;
    expect(s.combat!.blockers[named.sw!]).toEqual([im]);
    expect(laneOutcome(s, named.sw!).blocked).toBe(true);
    const after = resolveCombat(s).state;
    expect(after.players[1].discard).toContain(im);
    expect(after.cards[im]!.defId).toBe('copy');
    expectCardsConserved(after);
  });

  it("the defender can't play Imitate when no copy could block", () => {
    // Assassin can't block, so a copy of it couldn't either.
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'assassin' }]);
    const [s1, im] = give(s, 1, 'copy');
    expect(rejected(s1, { type: 'playCard', player: 1, iid: im })).toMatch(/no unit to copy/);
  });

  it('Rout returns Imitate to hand as Imitate', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'copy', as: 'im', decide: { cards: ['k'] } },
      { p: 1, card: 'rout', decide: { cards: ['im'] } },
    ]);
    expect(s.players[0].hand).toContain(named.im);
    expect(s.cards[named.im!]!.defId).toBe('copy');
  });

  it('Springald is ranged: it can block flying units', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'falcon', decide: { options: ['no'] } },
      { p: 1, card: 'springald', target: 0 },
    ]);
    expect(s.combat!.blockers[s.combat!.attackers[0]!]).toHaveLength(1);
  });

  it('Volley gives enemy creatures -1 defense, killing 1-defense ones', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'assassin', as: 'a' },
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'volley' },
    ]);
    expect(s.players[0].played).toContain(named.a);
    expect(defenseOf(s, named.k!)).toBe(3);
  });

  it('Snipe discards a creature', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'dragon', as: 'd' },
      { p: 1, card: 'snipe', decide: { cards: ['d'] } },
    ]);
    expect(s.players[0].discard).toContain(named.d);
  });

  it('instant supports are set aside until cleanup, then go with the other combat cards', () => {
    const { state: s, named } = playCombat(withDeck(newGame(), 0, 3), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 1, card: 'strategy', as: 'theirs' },
      { p: 0, card: 'strategy', as: 'mine' },
    ]);
    expect(s.combat!.setAside).toEqual([named.theirs, named.mine]);
    for (const ps of s.players) {
      expect([...ps.played, ...ps.discard, ...ps.battlefield]).not.toContain(named.mine);
      expect([...ps.played, ...ps.discard, ...ps.battlefield]).not.toContain(named.theirs);
    }
    expectCardsConserved(s);
    const after = resolveCombat(s).state;
    expect(after.players[0].played).toContain(named.mine);
    expect(after.players[1].discard).toContain(named.theirs);
    expectCardsConserved(after);
  });

  it("a set-aside instant can't be reshuffled into the deck and played again this combat", () => {
    const s0 = withPlayer(newGame(), 1, { deck: [], discard: [] });
    const { state: s, named } = playCombat(s0, [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 1, card: 'swordsman', target: 'sw' },
      { p: 0, card: 'horseman' },
      { p: 1, card: 'strategy', as: 'strat' }, // draws 1 from an empty deck and discard pile
    ]);
    expect(s.players[1].hand).not.toContain(named.strat);
    expect(s.combat!.setAside).toContain(named.strat);
  });

  it('Strategy draws a card for each unique type among your units in play', () => {
    const { state: s } = playCombat(withDeck(newGame(), 0, 3), [
      { p: 0, card: 'swordsman' },
      { p: 0, card: 'pikeman' }, // infantry again
      { p: 0, card: 'pegasus' }, // legendary and cavalry
      { p: 1, card: 'archer', target: 0 }, // theirs don't count
      { p: 0, card: 'strategy' },
    ]);
    expect(s.players[0].hand).toHaveLength(4 + 3);
  });

  it('Charm steals an attacker that damaged you and exiles itself', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'charm', target: 'k', as: 'w' },
    ]);
    const after = resolveCombat(s).state;
    expect(after.players[1].discard).toContain(named.k);
    expect(after.cards[named.k!]!.owner).toBe(1);
    expect(after.exile).toContain(named.w);
    expectCardsConserved(after);
  });

  it('Charm does nothing if the creature was blocked', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 1, card: 'pikeman', target: 0 },
      { p: 1, card: 'charm', target: 'sw' },
    ]);
    expect(resolveCombat(s).state.cards[named.sw!]!.owner).toBe(0);
  });

  it('Swarm draws when you play a card costing 4 or less this combat', () => {
    const s0 = withDeck(newGame(), 0, 3);
    const { state: s } = playCombat(s0, [
      { p: 0, card: 'swarm' },
      { p: 0, card: 'swordsman' },
      { p: 0, card: 'knight' },
    ]);
    expect(s.players[0].hand).toHaveLength(4 + 1);
  });

  it('Barrage gives up to two units -3 health', () => {
    const { state: s0, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'a' },
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'champion', as: 'c' },
    ]);
    const [s1, barrage] = give(s0, 1, 'barrage');
    const s2 = act(s1, { type: 'playCard', player: 1, iid: barrage });
    expect(s2.pending.decision).toMatchObject({
      prompt: 'barrage.weaken',
      cards: [named.a, named.k, named.c],
      max: 2,
    });
    const s3 = decide(s2, { cards: [named.a!, named.k!] }).state;
    expect(s3.combat!.attackers).toEqual([named.k, named.c]); // Swordsman 2 health dies
    expect(defenseOf(s3, named.k!)).toBe(1);
  });

  it('Barrage gives -6 health instead if you discard a siege unit from hand', () => {
    const { state: s0, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'a' },
      { p: 0, card: 'champion', as: 'c' },
    ]);
    const [s1, mangonel] = give(s0, 1, 'mangonel');
    const [s2, barrage] = give(s1, 1, 'barrage');
    const s3 = act(s2, { type: 'playCard', player: 1, iid: barrage });
    expect(s3.pending.decision).toMatchObject({ cards: [mangonel], max: 1 });
    const s4 = decide(s3, { cards: [mangonel] }).state;
    expect(s4.players[1].discard).toContain(mangonel);
    expect(s4.pending.decision).toMatchObject({ prompt: 'barrage.weakenMore', max: 2 });
    const s5 = decide(s4, { cards: [named.c!] }).state; // Champion 5 health
    expect(s5.combat!.attackers).toEqual([named.a]);
  });

  it('Barrage can choose an attacker and its blocker (the blocker leaves with it)', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'a' },
      { p: 1, card: 'swordsman', target: 'a', as: 'bl' },
      { p: 0, card: 'barrage', decide: { cards: ['a', 'bl'] } },
    ]);
    expect(s.players[0].battlefield).not.toContain(named.a);
    expect(s.players[1].battlefield).not.toContain(named.bl);
    expectCardsConserved(s);
  });

  it('Castle prevents damage from attacking non-siege creatures', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 0, card: 'mangonel' },
      { p: 1, card: 'castle' },
    ]);
    const outcomes = s.combat!.attackers.map((a) => laneOutcome(s, a));
    expect(outcomes.map((o) => [o.prevented, o.damage])).toEqual([
      [true, 0],
      [false, 5],
    ]);
    expect(resolveCombat(s).state.players[1].life).toBe(15);
  });

  it("Castle only protects its owner (the attacker's own Castle does nothing)", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'castle' },
      { p: 0, card: 'knight', as: 'k' },
    ]);
    expect(laneOutcome(s, named.k!)).toMatchObject({ prevented: false, damage: 4 });
  });

  it('Flanking deals 4 for each of your attacking unblocked cavalry or flying units', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight' }, // cavalry, unblocked: 4 + 4
      { p: 0, card: 'eagle' }, // flying, unblocked: 3 + 4
      { p: 0, card: 'swordsman' }, // infantry, unblocked: 2
      { p: 0, card: 'horseman', as: 'h' }, // cavalry, blocked: 0
      { p: 1, card: 'pikeman', target: 'h' },
      { p: 0, card: 'flanking' },
    ]);
    expect(resolveCombat(s).state.players[1].life).toBe(20 - 4 - 3 - 2 - 8);
  });

  it('Flanking does nothing for the defender, who has no attacking units', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 1, card: 'flanking' },
    ]);
    const after = resolveCombat(s).state;
    expect(after.players[0].life).toBe(20);
    expect(after.players[1].life).toBe(16);
  });

  it('The Message: the creature is exiled and you gain The Messiah', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sw' },
      { p: 0, card: 'the-message', target: 'sw' },
    ]);
    expect(powerOf(s, named.sw!)).toBe(2);
    expect(hasKeyword(s, named.sw!, 'devotion')).toBe(true);
    const after = resolveCombat(s).state;
    expect(after.players[0].life).toBe(22);
    expect(after.exile).toContain(named.sw);
    expect(defsOf(after, after.players[0].discard)).toContain('the-messiah');
  });

  it('The Messiah with The Message attached wins the game just after combat resolves', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'the-messiah', as: 's' },
      { p: 0, card: 'the-message', target: 's' },
    ]);
    const after = resolveCombat(s).state;
    expect(after.status).toEqual({ kind: 'finished', winner: 0, reason: 'alternateWin' });
    // Devotion and combat damage happened, and The Message leaves The Messiah alone (no exile).
    expect(after.players[0].life).toBe(23);
    expect(after.players[1].life).toBe(17);
    expect(after.exile).not.toContain(named.s);
  });

  it('a defender killed by combat damage loses before their Messiah can win', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 0, card: 'horseman' },
      { p: 0, card: 'horseman' },
      { p: 1, card: 'the-messiah', target: 'k', as: 'm' },
      { p: 1, card: 'the-message', target: 'm' },
    ]);
    s.players[1].life = 3; // +3 from The Messiah's devotion, then the two Horsemen deal 6
    expect(resolveCombat(s).state.status).toEqual({ kind: 'finished', winner: 0, reason: 'life' });
  });

  it("The Messiah doesn't win once The Message is gone", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'the-messiah', as: 's' },
      { p: 0, card: 'the-message', target: 's', as: 'm' },
      { p: 1, card: 'demolish', decide: { cards: ['m'] } },
    ]);
    const after = resolveCombat(s).state;
    expect(after.status.kind).toBe('playing');
    expect(after.players[1].discard).not.toContain(named.s);
  });

  it('Valor gives your creatures +2/+2', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'valor' },
      { p: 0, card: 'swordsman', as: 'sw' },
    ]);
    expect([powerOf(s, named.sw!), defenseOf(s, named.sw!)]).toEqual([4, 4]);
  });

  it('Wisdom: draw two and gain 3 life', () => {
    const s0 = withDeck(newGame(), 0, 3);
    const { state: s } = playCombat(s0, [
      { p: 0, card: 'wisdom', decide: { options: ['draw', 'life'] } },
    ]);
    expect(s.players[0].life).toBe(23);
    expect(s.players[0].hand).toHaveLength(6);
  });

  it('Wisdom: legendary creatures -2/-2 (only legendary, fixes A6) and yours +1/+1', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'k' },
      { p: 1, card: 'tree-of-life', target: 0, as: 'tree' },
      { p: 0, card: 'wisdom', decide: { options: ['legendary', 'buff'] } },
    ]);
    expect([powerOf(s, named.k!), defenseOf(s, named.k!)]).toEqual([5, 5]);
    expect(defenseOf(s, named.tree!)).toBe(8);
  });

  it('Wisdom needs exactly two choices', () => {
    const { state: s0 } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    const [s1, wis] = give(act(s0, { type: 'pass', player: 1 }), 0, 'wisdom');
    const s2 = act(s1, { type: 'playCard', player: 0, iid: wis });
    expect(rejected(s2, { type: 'decide', player: 0, options: ['draw'] })).toMatch(/at least 2/);
  });
});

describe('decisions', () => {
  it('block every other action until answered, and are owned by one player', () => {
    const { state: s0 } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    const [s1, sq] = give(act(s0, { type: 'pass', player: 1 }), 0, 'squire');
    const s = act(s1, { type: 'playCard', player: 0, iid: sq });
    expect(rejected(s, { type: 'pass', player: 0 })).toMatch(/choice first/);
    expect(rejected(s, { type: 'decide', player: 1, cards: [] })).toMatch(/not your choice/);
    expect(rejected(s, { type: 'decide', player: 0, cards: [12345] })).toMatch(
      /not one of the choices/,
    );
  });

  it('can be answered with nothing when optional', () => {
    const { state: s0 } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    const [s1, sq] = give(act(s0, { type: 'pass', player: 1 }), 0, 'squire');
    const s = act(s1, { type: 'playCard', player: 0, iid: sq });
    const after = act(s, { type: 'decide', player: 0, cards: [] });
    expect(after.pending.decision).toBeNull();
    expect(after.combat!.priority).toBe(1);
  });

  it('are skipped when there is nothing to choose', () => {
    // Squire with no other creature in play: no decision, priority passes straight on.
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'squire' }]);
    expect(s.pending.decision).toBeNull();
    expect(s.combat!.priority).toBe(1);
  });

  it('show up in the views without leaking hidden cards', () => {
    const [s0, ids] = giveMany(newGame(), 1, ['dragon']);
    const [s1, spy] = give(s0, 0, 'spy');
    const s = act(s1, { type: 'playCard', player: 0, iid: spy });
    expect(viewFor(s, 0).cards[ids[0]!]?.defId).toBe('dragon');
    expect(viewFor(s, 1).decision).toMatchObject({ player: 0, prompt: 'spy.discard', cards: null });
    expect(handDefs(s, 1)).toContain('dragon');
  });

  it('every card in hand that can be played offers its targets', () => {
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'knight' }]);
    const [s1, rage] = give(s, 1, 'rage');
    expect(playTargets(s1, 1, rage)).toEqual(s.combat!.attackers);
  });
});
