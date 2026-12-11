import type { InstanceId, PlayerId, Tier } from './types';

export type RefreshPayment = 'free' | 'currency' | 'life';

/** Everything a player (or, for `timeout`, the server) can submit to the engine. */
export type Action =
  /**
   * `target` is required when the card needs one at play time: the attacking creature a blocker
   * blocks, or the creature an attached support goes on. It must be absent otherwise. Other
   * choices a card needs are asked for afterwards, as decisions.
   */
  | { type: 'playCard'; player: PlayerId; iid: InstanceId; target?: InstanceId }
  /** Answer the pending decision: chosen cards (kind 'cards') or option keys (kind 'options'). */
  | { type: 'decide'; player: PlayerId; cards?: InstanceId[]; options?: string[] }
  /** Pass priority during combat. Two passes in a row resolve combat. */
  | { type: 'pass'; player: PlayerId }
  | { type: 'buyShopCard'; player: PlayerId; iid: InstanceId }
  /** Free trade: buy from a shop discard pile at or below your shop level. */
  | { type: 'buyFromShopDiscard'; player: PlayerId; iid: InstanceId }
  | { type: 'buyBasic'; player: PlayerId; cardId: string }
  | { type: 'refreshShop'; player: PlayerId; tier: Tier; payment: RefreshPayment }
  | { type: 'upgradeShop'; player: PlayerId }
  /** The Ancient: spend currency to add a worship counter. */
  | { type: 'worship'; player: PlayerId }
  | { type: 'endTurn'; player: PlayerId }
  | { type: 'concede'; player: PlayerId }
  /**
   * Submitted by the server when a player's clock runs out. Not offered by getLegalActions. It
   * acts for them: a pending decision gets its first valid answer, in combat they pass, and
   * otherwise their turn ends.
   */
  | { type: 'timeout'; player: PlayerId };

export type ActionType = Action['type'];
