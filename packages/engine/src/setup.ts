import { CARD_LIBRARY } from './cards/library';
import type { GameEvent } from './events';
import type { Ctx } from './ops';
import { createInstance, emit, replaceShop, shuffleInPlace } from './ops';
import { drain } from './flow';
import { startTurn } from './reducer';
import { nextInt, seedRng } from './rng';
import type { RulesConfig } from './rules';
import { DEFAULT_RULES } from './rules';
import type { GameState, PlayerState } from './state';
import type { PlayerId, Tier } from './types';
import { isTier, PLAYERS, TIERS } from './types';

export interface CreateGameOptions {
  seed: number;
  rules?: Partial<RulesConfig>;
  /** Defaults to a random player (from the seed). */
  startingPlayer?: PlayerId;
}

function emptyTierRecord(): Record<Tier, number[]> {
  return { 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
}

function newPlayer(rules: RulesConfig): PlayerState {
  return {
    life: rules.startingLife,
    hand: [],
    deck: [],
    discard: [],
    played: [],
    leader: null,
    shop: [],
    shopLevel: rules.minShopLevel,
    currency: 0,
    freeRefreshes: 0,
    battlefield: [],
    attackedThisTurn: false,
    knownByOpponent: [],
    bought: [],
    lastTurn: null,
  };
}

/** Sets up a new game: shop piles, starting hands, starting shops, and the first turn. */
export function createGame(options: CreateGameOptions): { state: GameState; events: GameEvent[] } {
  const rules: RulesConfig = { ...DEFAULT_RULES, ...options.rules };
  const state: GameState = {
    rules,
    rng: seedRng(options.seed),
    nextIid: 1,
    seq: 1,
    cards: {},
    players: [newPlayer(rules), newPlayer(rules)],
    shopPiles: emptyTierRecord(),
    shopDiscards: emptyTierRecord(),
    exile: [],
    startingPlayer: 0,
    turnPlayer: 0,
    turnNumber: 1,
    turn: { currencyPlayed: [], effects: [] },
    combat: null,
    pending: { decision: null, stack: [] },
    status: { kind: 'playing' },
  };
  const ctx: Ctx = { s: state, events: [] };

  // Shop pool: every pool card goes onto the pile matching its cost, then each pile is shuffled.
  for (const def of CARD_LIBRARY) {
    if (def.poolCopies === 0) continue;
    if (def.cost === null || !isTier(def.cost)) {
      throw new Error(`Pool card ${def.id} must cost 2–7`);
    }
    for (let i = 0; i < def.poolCopies; i++) {
      state.shopPiles[def.cost].push(createInstance(ctx, def.id, null));
    }
  }
  for (const tier of TIERS) shuffleInPlace(ctx, state.shopPiles[tier]);

  let starting = options.startingPlayer;
  if (starting === undefined) {
    const [roll, rng] = nextInt(state.rng, 2);
    state.rng = rng;
    starting = roll as PlayerId;
  }
  state.startingPlayer = starting;
  state.turnPlayer = starting;
  emit(ctx, { type: 'gameStarted', startingPlayer: starting });

  for (const p of PLAYERS) {
    for (const { cardId, count } of rules.startingHand) {
      for (let i = 0; i < count; i++) state.players[p].hand.push(createInstance(ctx, cardId, p));
      // The starting hand is public knowledge (the rules say what it is).
      for (let i = 0; i < count; i++) state.players[p].knownByOpponent.push(cardId);
    }
  }

  // Starting shops: starting player first, matching the legacy order.
  for (const p of [starting, starting === 0 ? 1 : 0] as const) {
    replaceShop(ctx, p, rules.minShopLevel, 'setup');
  }

  startTurn(ctx, starting);
  drain(ctx);
  return { state, events: ctx.events };
}
