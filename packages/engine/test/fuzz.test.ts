import { describe, expect, it } from 'vitest';
import type { Action, ActionType, GameEvent, GameState, RngState } from '../src';
import {
  applyAction,
  awaitingPlayer,
  CARD_LIBRARY,
  createGame,
  getLegalActions,
  nextInt,
  seedRng,
} from '../src';
import { expectCardsConserved, expectCombatConsistent, giveMany } from './helpers';

/**
 * Plays games with random legal actions and checks invariants after every step. This catches
 * crash and bookkeeping bugs that per-feature tests miss.
 */
function playRandomly(
  start: GameState,
  seed: number,
  maxSteps: number,
  onEvents: (action: Action, events: GameEvent[]) => void,
): void {
  let s = start;
  let rng: RngState = seedRng(seed * 7919);
  const log: Action[] = [];

  for (let step = 0; step < maxSteps && s.status.kind === 'playing'; step++) {
    const p = awaitingPlayer(s)!;
    // Conceding is always legal; leave it out or games end instantly.
    const options = getLegalActions(s, p).filter((a) => a.type !== 'concede');
    expect(options.length, `seed ${seed} step ${step}: no legal actions`).toBeGreaterThan(0);

    const [i, next] = nextInt(rng, options.length);
    rng = next;
    const action = options[i]!;
    const result = applyAction(s, action);
    if (!result.ok) {
      throw new Error(`seed ${seed} step ${step}: legal action rejected: ${result.error}`);
    }
    s = result.state;
    log.push(action);
    onEvents(action, result.events);

    expectCardsConserved(s);
    expectCombatConsistent(s);
    for (const ps of s.players) {
      expect(ps.currency).toBeGreaterThanOrEqual(0);
      expect(ps.shopLevel).toBeGreaterThanOrEqual(2);
      expect(ps.shopLevel).toBeLessThanOrEqual(7);
      expect(ps.shop.length).toBeLessThanOrEqual(s.rules.shopSize);
    }
    if (s.pending.decision) expect(awaitingPlayer(s)).toBe(s.pending.decision.player);
  }

  // Replaying the same actions from the same start reproduces the same state exactly.
  let replay = start;
  for (const a of log) {
    const r = applyAction(replay, a);
    if (!r.ok) throw new Error(`seed ${seed}: replay diverged: ${r.error}`);
    replay = r.state;
  }
  expect(replay).toEqual(s);
}

describe('random play', () => {
  const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
  const seenActions = new Set<ActionType>();
  const stats = { combats: 0, blocks: 0, attachments: 0, wonOnLife: 0 };

  it.each(SEEDS)('seed %i: random legal actions keep the game consistent', (seed) => {
    playRandomly(createGame({ seed }).state, seed, 600, (action, events) => {
      seenActions.add(action.type);
      for (const e of events) {
        if (e.type === 'combatEnded') stats.combats++;
        if (e.type === 'blockDeclared') stats.blocks++;
        if (e.type === 'supportAttached') stats.attachments++;
        if (e.type === 'gameEnded' && e.reason === 'life') stats.wonOnLife++;
      }
    });
  });

  it('exercised every player action type', () => {
    const expected: ActionType[] = [
      'playCard',
      'buyShopCard',
      'buyBasic',
      'refreshShop',
      'upgradeShop',
      'endTurn',
      'pass',
      'decide',
    ];
    expect([...seenActions].sort()).toEqual(expect.arrayContaining(expected.sort()));
  });

  it('reached combat, blocks, attachments and combat wins', () => {
    expect(stats.combats).toBeGreaterThan(0);
    expect(stats.blocks).toBeGreaterThan(0);
    expect(stats.attachments).toBeGreaterThan(0);
    expect(stats.wonOnLife).toBeGreaterThan(0);
  });
});

/**
 * Like random play, but both players start with random cards from the whole library in hand
 * and deck, so every card's ability gets exercised, not just what the shops happen to offer.
 */
describe('random play with every card', () => {
  const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
  const played = new Set<string>();

  function chaosStart(seed: number): GameState {
    let s = createGame({ seed }).state;
    let rng = seedRng(seed * 104729);
    const pick = () => {
      const [i, next] = nextInt(rng, CARD_LIBRARY.length);
      rng = next;
      return CARD_LIBRARY[i]!.id;
    };
    for (const p of [0, 1] as const) {
      s = giveMany(s, p, Array.from({ length: 10 }, pick), 'hand')[0];
      s = giveMany(s, p, Array.from({ length: 12 }, pick), 'deck')[0];
      s = giveMany(s, p, ['gold', 'gold', 'silver'], 'hand')[0];
    }
    return s;
  }

  it.each(SEEDS)('seed %i', (seed) => {
    playRandomly(chaosStart(seed), seed, 400, (_action, events) => {
      for (const e of events) if (e.type === 'cardPlayed') played.add(e.defId);
    });
  });

  it('played every card in the library at least once', () => {
    const missing = CARD_LIBRARY.map((c) => c.id).filter((id) => !played.has(id));
    expect(missing).toEqual([]);
  });
});
