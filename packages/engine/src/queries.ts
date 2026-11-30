import { getAbility } from './abilities/registry';
import { getCardDef } from './cards/library';
import type { CardDef } from './cards/types';
import type { CardInstance, GameState, PlayerState } from './state';
import type { InstanceId, PlayerId, Tier } from './types';

// Read-only helpers. Anything that depends on modifiers (cost reductions, dynamic currency
// values, stat changes) is computed here, never written into definitions or instances.

export function instance(s: GameState, iid: InstanceId): CardInstance {
  const card = s.cards[iid];
  if (!card) throw new Error(`Unknown card instance: ${iid}`);
  return card;
}

export function defOf(s: GameState, iid: InstanceId): CardDef {
  return getCardDef(instance(s, iid).defId);
}

export function player(s: GameState, p: PlayerId): PlayerState {
  return s.players[p];
}

/** Is this card in its owner's leader slot or on the battlefield? */
export function isActive(s: GameState, iid: InstanceId): boolean {
  const card = s.cards[iid];
  if (!card || card.owner === null) return false;
  const ps = s.players[card.owner];
  return ps.leader === iid || ps.battlefield.includes(iid);
}

/** Active cards that have abilities, in the order they entered play (oldest first). */
export function activeSources(s: GameState): InstanceId[] {
  const ids: InstanceId[] = [];
  for (const ps of s.players) {
    if (ps.leader !== null) ids.push(ps.leader);
    ids.push(...ps.battlefield);
  }
  return ids
    .filter((iid) => getAbility(instance(s, iid).defId) !== undefined)
    .sort((a, b) => (instance(s, a).enteredAt ?? 0) - (instance(s, b).enteredAt ?? 0));
}

/** The shop level a player can refresh from right now (Breakthrough overrides it this turn). */
export function effectiveShopLevel(s: GameState, p: PlayerId): Tier {
  if (s.turnPlayer === p) {
    for (const e of s.turn.effects) if (e.kind === 'shopLevel') return e.level;
  }
  return player(s, p).shopLevel;
}

/**
 * Current cost of a card. Cards in a player's own shop get that player's discounts (Merchant
 * this turn, Beethoven as leader). Never below 0.
 */
export function costOf(s: GameState, iid: InstanceId): number | null {
  const base = defOf(s, iid).cost;
  if (base === null) return null;
  let cost = base;
  for (const p of [0, 1] as const) {
    if (!player(s, p).shop.includes(iid)) continue;
    if (s.turnPlayer === p) {
      for (const e of s.turn.effects) if (e.kind === 'shopDiscount') cost -= e.amount;
    }
    const leader = player(s, p).leader;
    if (leader !== null) cost += getAbility(instance(s, leader).defId)?.shopCostMod ?? 0;
  }
  return Math.max(0, cost);
}

/** The currency a card would add if `p` played it now (Cobalt and Black market vary). */
export function currencyValueOf(s: GameState, iid: InstanceId, p: PlayerId): number {
  const ability = getAbility(instance(s, iid).defId);
  return ability?.value ? ability.value(s, iid, p) : (defOf(s, iid).value ?? 0);
}

export function upgradeCost(s: GameState, p: PlayerId): number {
  return s.rules.upgradeCostBase + player(s, p).shopLevel;
}

export function isFinished(s: GameState): boolean {
  return s.status.kind === 'finished';
}

/**
 * Whose input the game is waiting for, or null when it's over: the player who owes a pending
 * decision, else whoever has priority in combat, else the turn player. The online clock runs for
 * this player.
 */
export function awaitingPlayer(s: GameState): PlayerId | null {
  if (isFinished(s)) return null;
  if (s.pending.decision) return s.pending.decision.player;
  return s.combat ? s.combat.priority : s.turnPlayer;
}
