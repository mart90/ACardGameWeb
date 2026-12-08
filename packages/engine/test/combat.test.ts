import { describe, expect, it } from 'vitest';
import type { GameState, LaneOutcome } from '../src';
import {
  awaitingPlayer,
  canPlay,
  getLegalActions,
  laneOutcome,
  playTargets,
  powerOf,
  defenseOf,
  subtypesOf,
} from '../src';
import {
  act,
  expectCombatConsistent,
  expectCardsConserved,
  give,
  newGame,
  playCombat,
  rejected,
  resolveCombat,
  run,
  withPlayer,
} from './helpers';

// Player 0 attacks, player 1 defends, unless stated otherwise.

describe('starting combat', () => {
  it('playing a creature starts combat with you as the attacker, then the defender may respond', () => {
    const [s0, sword] = give(newGame(), 0, 'swordsman');
    const { state: s, events } = run(s0, { type: 'playCard', player: 0, iid: sword });
    expect(s.combat).toMatchObject({ attacker: 0, defender: 1, priority: 1, attackers: [sword] });
    expect(s.players[0].battlefield).toEqual([sword]);
    expect(s.players[0].attackedThisTurn).toBe(true);
    expect(awaitingPlayer(s)).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['combatStarted', 'cardPlayed', 'creatureAttacking']);
    expectCombatConsistent(s);
  });

  it('a permanent support can start combat', () => {
    const [s0, smith] = give(newGame(), 0, 'blacksmith');
    const s = act(s0, { type: 'playCard', player: 0, iid: smith });
    expect(s.combat?.attackers).toEqual([]);
    expect(s.players[0].battlefield).toEqual([smith]);
  });

  it('instant and attached supports cannot start combat', () => {
    let s = newGame();
    let rout: number, rage: number;
    [s, rout] = give(s, 0, 'rout');
    [s, rage] = give(s, 0, 'rage');
    expect(rejected(s, { type: 'playCard', player: 0, iid: rout })).toMatch(/can't start combat/);
    expect(rejected(s, { type: 'playCard', player: 0, iid: rage })).toMatch(/during combat/);
  });

  it('you can only attack once per turn, but can keep buying afterwards', () => {
    let { state: s } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    s = resolveCombat(s).state;
    expect(s.combat).toBeNull();
    let again: number;
    [s, again] = give(s, 0, 'horseman');
    expect(rejected(s, { type: 'playCard', player: 0, iid: again })).toMatch(/already attacked/);
    s = withPlayer(s, 0, { currency: 3 });
    s = act(s, { type: 'buyBasic', player: 0, cardId: 'silver' });
    s = act(s, { type: 'endTurn', player: 0 });
    // The flag resets on the next turn.
    expect(s.players[1].attackedThisTurn).toBe(false);
  });

  it('the defender cannot start combat on the attacker turn', () => {
    const [s, sword] = give(newGame(), 1, 'swordsman');
    expect(rejected(s, { type: 'playCard', player: 1, iid: sword })).toMatch(/not your move/);
  });
});

describe('during combat', () => {
  const inCombat = (): GameState => playCombat(newGame(), [{ p: 0, card: 'swordsman' }]).state;

  it('currency, action and leader cards cannot be played', () => {
    let s = inCombat();
    s = act(s, { type: 'pass', player: 1 });
    const silver = s.players[0].hand[0]!;
    expect(rejected(s, { type: 'playCard', player: 0, iid: silver })).toMatch(/during combat/);
    let well: number, leader: number;
    [s, well] = give(s, 0, 'well');
    [s, leader] = give(s, 0, 'cleopatra');
    expect(rejected(s, { type: 'playCard', player: 0, iid: well })).toMatch(/during combat/);
    expect(rejected(s, { type: 'playCard', player: 0, iid: leader })).toMatch(/during combat/);
  });

  it('shop actions and ending the turn are not allowed', () => {
    let s = inCombat();
    s = act(s, { type: 'pass', player: 1 });
    s = withPlayer(s, 0, { currency: 9 });
    expect(rejected(s, { type: 'endTurn', player: 0 })).toMatch(/pass/);
    expect(rejected(s, { type: 'buyBasic', player: 0, cardId: 'silver' })).toMatch(/combat/);
    expect(rejected(s, { type: 'upgradeShop', player: 0 })).toMatch(/combat/);
    expect(rejected(s, { type: 'refreshShop', player: 0, tier: 2, payment: 'free' })).toMatch(
      /combat/,
    );
  });

  it('priority alternates after every play and pass', () => {
    let s = inCombat();
    expect(awaitingPlayer(s)).toBe(1);
    s = act(s, { type: 'pass', player: 1 });
    expect(awaitingPlayer(s)).toBe(0);
    expect(rejected(s, { type: 'pass', player: 1 })).toMatch(/not your move/);
  });

  it('two passes in a row resolve combat; a play in between resets the count', () => {
    let s = inCombat();
    s = act(s, { type: 'pass', player: 1 });
    let horse: number;
    [s, horse] = give(s, 0, 'horseman');
    s = act(s, { type: 'playCard', player: 0, iid: horse });
    s = act(s, { type: 'pass', player: 1 });
    expect(s.combat).not.toBeNull();
    s = act(s, { type: 'pass', player: 0 });
    expect(s.combat).toBeNull();
    expect(s.players[1].life).toBe(20 - 2 - 3);
  });

  it('legal actions in combat are plays (with targets) and pass', () => {
    let s = inCombat();
    let blocker: number;
    [s, blocker] = give(s, 1, 'swordsman');
    const actions = getLegalActions(s, 1);
    const attacker = s.combat!.attackers[0]!;
    expect(actions).toContainEqual({ type: 'playCard', player: 1, iid: blocker, target: attacker });
    expect(actions).toContainEqual({ type: 'pass', player: 1 });
    expect(actions.some((a) => a.type === 'endTurn' || a.type === 'buyBasic')).toBe(false);
  });
});

describe('blocking', () => {
  it('a defending creature must target an attacking creature', () => {
    let s = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]).state;
    let blocker: number;
    [s, blocker] = give(s, 1, 'swordsman');
    expect(rejected(s, { type: 'playCard', player: 1, iid: blocker })).toMatch(
      /Choose an attacking/,
    );
    const notAttacker = s.players[0].hand[0]!;
    expect(rejected(s, { type: 'playCard', player: 1, iid: blocker, target: notAttacker })).toMatch(
      /not an attacking creature/,
    );
  });

  it('the defender cannot play creatures when nothing is attacking', () => {
    let s = playCombat(newGame(), [{ p: 0, card: 'blacksmith' }]).state;
    let blocker: number;
    [s, blocker] = give(s, 1, 'swordsman');
    expect(canPlay(s, 1, blocker)).toBe(false);
  });

  it('attacking creatures never take a target', () => {
    let s = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]).state;
    s = act(s, { type: 'pass', player: 1 });
    let horse: number;
    [s, horse] = give(s, 0, 'horseman');
    const target = s.combat!.attackers[0]!;
    expect(rejected(s, { type: 'playCard', player: 0, iid: horse, target })).toMatch(
      /does not take a target/,
    );
  });

  it("creatures that can't block can still attack", () => {
    let s = playCombat(newGame(), [{ p: 0, card: 'assassin' }]).state;
    expect(s.combat!.attackers).toHaveLength(1);
    let assassin: number;
    [s, assassin] = give(s, 1, 'assassin');
    expect(
      rejected(s, { type: 'playCard', player: 1, iid: assassin, target: s.combat!.attackers[0]! }),
    ).toMatch(/can't block/);
  });

  it('flying attackers can only be blocked by flying or ranged creatures (or Tree of life)', () => {
    const s = playCombat(newGame(), [{ p: 0, card: 'falcon' }]).state;
    const falcon = s.combat!.attackers[0]!;
    const tryBlock = (card: string) => {
      const [s1, b] = give(s, 1, card);
      return playTargets(s1, 1, b).includes(falcon);
    };
    expect(tryBlock('swordsman')).toBe(false);
    expect(tryBlock('archer')).toBe(true);
    expect(tryBlock('great-eagle')).toBe(true);
    expect(tryBlock('tree-of-life')).toBe(true);
  });

  it("Horse archer can't be blocked by infantry", () => {
    const s = playCombat(newGame(), [{ p: 0, card: 'horse-archer' }]).state;
    const ha = s.combat!.attackers[0]!;
    const tryBlock = (card: string) => {
      const [s1, b] = give(s, 1, card);
      return playTargets(s1, 1, b).includes(ha);
    };
    expect(tryBlock('swordsman')).toBe(false);
    expect(tryBlock('pikeman')).toBe(false);
    expect(tryBlock('knight')).toBe(true);
    expect(tryBlock('falcon')).toBe(true);
    expect(tryBlock('archer')).toBe(true);
  });

  it('taunt: a taunt attacker must be (successfully) blocked first, if the blocker can', () => {
    let { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'champion', as: 'champ' },
      { p: 0, card: 'swordsman', as: 'sword' },
    ]);
    let b1: number;
    [s, b1] = give(s, 1, 'swordsman');
    expect(playTargets(s, 1, b1)).toEqual([named.champ]);
    expect(rejected(s, { type: 'playCard', player: 1, iid: b1, target: named.sword! })).toMatch(
      /must block champion first/,
    );

    // One Swordsman doesn't block Champion (4/5), so the next blocker must still go there.
    s = act(s, { type: 'playCard', player: 1, iid: b1, target: named.champ! });
    s = act(s, { type: 'pass', player: 0 });
    let b2: number;
    [s, b2] = give(s, 1, 'swordsman');
    expect(playTargets(s, 1, b2)).toEqual([named.champ]);
    // Tree of life (1/10) blocks it; then other attackers can be blocked.
    let tree: number;
    [s, tree] = give(s, 1, 'tree-of-life');
    s = act(s, { type: 'playCard', player: 1, iid: tree, target: named.champ! });
    s = act(s, { type: 'pass', player: 0 });
    expect(playTargets(s, 1, b2).sort()).toEqual([named.champ, named.sword].sort());
  });

  it('taunt does not force a block the blocker cannot make', () => {
    let { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'champion', as: 'champ' },
      { p: 0, card: 'wings', target: 'champ' }, // champion now flies
      { p: 0, card: 'swordsman', as: 'sword' },
    ]);
    let b: number;
    [s, b] = give(s, 1, 'swordsman');
    expect(playTargets(s, 1, b)).toEqual([named.sword]);
  });

  it('several blockers can block the same attacker', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'knight' },
      { p: 1, card: 'swordsman', target: 0 },
      { p: 1, card: 'squire', target: 0 },
    ]);
    expect(s.combat!.blockers[s.combat!.attackers[0]!]).toHaveLength(2);
    expectCombatConsistent(s);
  });
});

describe('combat resolution', () => {
  // [attacker, blockers, expected { blocked, damage }]
  const table: [string, string[], Pick<LaneOutcome, 'blocked' | 'damage'>][] = [
    ['horseman', [], { blocked: false, damage: 3 }], // 3/2 unblocked
    ['horseman', ['swordsman'], { blocked: true, damage: 0 }], // def 2 <= block power 2
    ['knight', ['swordsman'], { blocked: false, damage: 4 }], // 4/3 vs 2/2: neither condition
    ['swordsman', ['pikeman'], { blocked: true, damage: 0 }], // power 2 < block defense 3
    ['knight', ['swordsman', 'squire'], { blocked: true, damage: 0 }], // def 3 <= power 2+1
    ['catapult', ['swordsman'], { blocked: true, damage: 3 }], // overwhelming: 5 - 2
    ['catapult', ['tree-of-life'], { blocked: true, damage: 0 }], // overwhelming fully absorbed
    ['trebuchet', ['swordsman', 'squire'], { blocked: true, damage: 3 }], // 7 - (2+2)
  ];

  it.each(table)('%s blocked by %j', (attacker, blockers, expected) => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: attacker },
      ...blockers.map((card) => ({ p: 1 as const, card, target: 0 })),
    ]);
    const outcome = laneOutcome(s, s.combat!.attackers[0]!);
    expect(outcome).toMatchObject(expected);
    const before = s.players[1].life;
    // Tree of life gains life equal to the blocked unit's power when it blocks successfully.
    const gain = blockers.includes('tree-of-life') && outcome.blocked ? outcome.power : 0;
    const { state: after, events } = resolveCombat(s);
    expect(after.players[1].life).toBe(before - expected.damage + gain);
    expect(events.find((e) => e.type === 'laneResolved')).toMatchObject({ outcome: expected });
  });

  it('damage from all lanes adds up', () => {
    const { state: s } = playCombat(newGame(), [
      { p: 0, card: 'horseman' },
      { p: 0, card: 'knight' },
      { p: 1, card: 'swordsman', target: 0 },
    ]);
    const { state: after, events } = resolveCombat(s);
    expect(after.players[1].life).toBe(20 - 4);
    expect(events.find((e) => e.type === 'combatEnded')).toEqual({
      type: 'combatEnded',
      attacker: 0,
      damage: 4,
    });
  });

  it('attacker cards go to "played this turn", defender cards to their discard pile', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'atk' },
      { p: 1, card: 'squire', target: 0, as: 'blk' },
      { p: 1, card: 'rage', target: 'blk', as: 'rage' },
      { p: 0, card: 'blacksmith', as: 'smith' },
    ]);
    const after = resolveCombat(s).state;
    expect(after.players[0].played).toEqual(expect.arrayContaining([named.atk, named.smith]));
    expect(after.players[1].discard).toEqual(expect.arrayContaining([named.blk, named.rage]));
    expect(after.players[0].battlefield).toEqual([]);
    expect(after.players[1].battlefield).toEqual([]);
    expectCardsConserved(after);
    // The attacker's cards reach the discard pile at end of turn.
    const ended = act(after, { type: 'endTurn', player: 0 });
    expect(ended.players[0].played).toEqual([]);
  });

  it('an attacking creature with exileWhenBlocked (Assassin) is exiled when blocked', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'assassin', as: 'a' },
      { p: 1, card: 'pikeman', target: 0 }, // 5 < 3? no. def 1 <= 2: blocked
    ]);
    const after = resolveCombat(s).state;
    expect(after.exile).toContain(named.a);
    expect(after.players[1].life).toBe(20);
  });

  it('an unblocked Assassin is not exiled', () => {
    const { state: s, named } = playCombat(newGame(), [{ p: 0, card: 'assassin', as: 'a' }]);
    const after = resolveCombat(s).state;
    expect(after.players[0].played).toContain(named.a);
    expect(after.players[1].life).toBe(14);
  });

  it('lethal combat damage ends the game', () => {
    const s0 = withPlayer(newGame(), 1, { life: 3 });
    const { state: s } = playCombat(s0, [{ p: 0, card: 'horseman' }]);
    const { state: after, events } = resolveCombat(s);
    expect(after.status).toEqual({ kind: 'finished', winner: 0, reason: 'life' });
    // The game stops the moment it's won: no further triggers or cleanup run.
    expect(events.at(-1)?.type).toBe('gameEnded');
    expect(after.pending).toEqual({ decision: null, stack: [] });
  });

  it('after combat the attacker continues their turn', () => {
    const { state: s } = playCombat(newGame(), [{ p: 0, card: 'swordsman' }]);
    const after = resolveCombat(s).state;
    expect(awaitingPlayer(after)).toBe(0);
    expect(after.turnPlayer).toBe(0);
  });
});

describe('attached supports', () => {
  it('add their stats to the creature they are attached to', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sword' },
      { p: 0, card: 'rage', target: 'sword' },
      { p: 0, card: 'inspiration', target: 'sword' },
    ]);
    expect(powerOf(s, named.sword!)).toBe(2 + 3 + 3);
    expect(defenseOf(s, named.sword!)).toBe(2 + 2);
  });

  it('can be played by either side on either side, unless restricted', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'knight' },
      { p: 1, card: 'rage', target: 'knight' }, // defender pumps the attacker: legal, if odd
    ]);
    expect(powerOf(s, named.knight!)).toBe(7);
  });

  it('respect friendly/enemy and subtype restrictions', () => {
    const { state: s0, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sword' },
      { p: 0, card: 'catapult', as: 'cat' },
      { p: 1, card: 'squire', target: 0, as: 'squire' },
    ]);
    const targetsFor = (p: 0 | 1, card: string) => {
      let s = s0;
      if (s.combat!.priority !== p) s = act(s, { type: 'pass', player: s.combat!.priority });
      const [s1, iid] = give(s, p, card);
      return playTargets(s1, p, iid).sort();
    };
    expect(targetsFor(0, 'siege-engineers')).toEqual([named.cat]); // siege only
    expect(targetsFor(0, 'lifelink')).toEqual([named.sword]); // friendly, non-siege
    expect(targetsFor(0, 'vigilance')).toEqual([named.sword, named.cat].sort()); // friendly
    expect(targetsFor(0, 'charm')).toEqual([named.squire]); // enemy only
    expect(targetsFor(1, 'charm')).toEqual([named.sword, named.cat].sort());
  });

  it('Wings grants flying (fixes A1), which changes who can block', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'swordsman', as: 'sword' },
      { p: 0, card: 'wings', target: 'sword' },
    ]);
    expect(subtypesOf(s, named.sword!)).toContain('flying');
    expect(powerOf(s, named.sword!)).toBe(5);
    const [s1, blocker] = give(s, 1, 'swordsman');
    expect(canPlay(s1, 1, blocker)).toBe(false);
    // Flying is granted, not written onto the card: a fresh swordsman doesn't fly.
    const [s2, other] = give(s1, 0, 'swordsman');
    expect(subtypesOf(s2, other)).not.toContain('flying');
  });

  it("follow their own owner's destination at cleanup", () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'knight' },
      { p: 1, card: 'rage', target: 'knight', as: 'rage' },
    ]);
    const after = resolveCombat(s).state;
    expect(after.players[0].played).toContain(named.knight);
    expect(after.players[1].discard).toContain(named.rage);
  });

  it('leave with the creature they are attached to', () => {
    const { state: s, named } = playCombat(newGame(), [
      { p: 0, card: 'knight', as: 'knight' },
      { p: 0, card: 'rage', target: 'knight', as: 'rage' },
      { p: 1, card: 'snipe', decide: { cards: ['knight'] } },
    ]);
    expect(s.players[0].battlefield).toEqual([]);
    expect(s.players[0].discard).toContain(named.knight);
    expect(s.players[0].played).toContain(named.rage);
  });
});
