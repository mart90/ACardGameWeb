import type { Tier } from './types';

/**
 * Tunable rule constants. Stored in game state so a game is self-describing, and so gameplay
 * redesign experiments can change numbers without touching code.
 */
export interface RulesConfig {
  startingLife: number;
  startingHand: readonly { cardId: string; count: number }[];
  shopSize: number;
  drawPerTurn: number;
  /** Cards the starting player draws at the end of the very first turn of the game. */
  firstTurnDraw: number;
  minShopLevel: Tier;
  maxShopLevel: Tier;
  /** Upgrading costs this plus the current shop level. */
  upgradeCostBase: number;
  freeRefreshesPerTurn: number;
  paidRefresh: { currency: number; life: number };
  /** At end of turn, lose (hand size − limit) life if the hand is larger than this. */
  fatigueHandLimit: number;
  /** Card ids that can always be bought (unlimited supply). */
  basicSupply: readonly string[];
}

export const DEFAULT_RULES: RulesConfig = {
  startingLife: 20,
  startingHand: [{ cardId: 'silver', count: 4 }],
  shopSize: 3,
  drawPerTurn: 3,
  firstTurnDraw: 2,
  minShopLevel: 2,
  maxShopLevel: 7,
  upgradeCostBase: 3,
  freeRefreshesPerTurn: 1,
  paidRefresh: { currency: 1, life: 3 },
  fatigueHandLimit: 12,
  basicSupply: ['silver', 'gold'],
};
