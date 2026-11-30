import { getAbility } from './abilities/registry';
import type { Action, RefreshPayment } from './actions';
import { getCardDef, hasCardDef } from './cards/library';
import { checkAttach, checkBlock, hasKeyword } from './combat-rules';
import {
  awaitingPlayer,
  costOf,
  defOf,
  effectiveShopLevel,
  instance,
  isFinished,
  player,
  upgradeCost,
} from './queries';
import type { Decision, GameState } from './state';
import type { InstanceId, PlayerId, Tier } from './types';
import { TIERS } from './types';

/**
 * Single source of truth for what's allowed. Each check returns null when the action is legal,
 * or a human-readable reason when it isn't. The reducer, getLegalActions, the UI (to explain why
 * something is greyed out) and the server all use these.
 */
export type Illegal = string | null;

function checkActing(s: GameState, p: PlayerId): Illegal {
  if (isFinished(s)) return 'The game is over';
  if (awaitingPlayer(s) !== p) return 'It is not your move';
  if (s.pending.decision) return 'Make your choice first';
  return null;
}

/** Shop actions and ending the turn happen outside combat, on your own turn. */
function checkMainPhase(s: GameState, p: PlayerId): Illegal {
  const acting = checkActing(s, p);
  if (acting) return acting;
  if (s.combat) return 'Not during combat';
  return null;
}

/**
 * Does playing this card need a target? Blockers target the attacking creature they block, and
 * attached supports target the creature they go on.
 */
export function needsTarget(s: GameState, p: PlayerId, iid: InstanceId): boolean {
  const def = defOf(s, iid);
  if (def.type === 'creature') return s.combat !== null && s.combat.defender === p;
  return def.type === 'support' && def.supportKind === 'attached';
}

function checkPlayBasics(s: GameState, p: PlayerId, iid: InstanceId, target?: InstanceId): Illegal {
  const def = defOf(s, iid);
  const combat = s.combat;
  const wantsTarget = needsTarget(s, p, iid);
  if (!wantsTarget && target !== undefined) return 'That card does not take a target';

  if (def.type === 'currency' || def.type === 'action' || def.type === 'leader') {
    return combat ? `You can't play ${def.type} cards during combat` : null;
  }

  // Creatures and supports. Outside combat, playing one starts combat (once per turn).
  if (!combat && player(s, p).attackedThisTurn) return 'You already attacked this turn';

  if (def.type === 'creature') {
    if (combat?.noReplay.includes(iid)) return "You can't play that again this combat";
    if (!wantsTarget) return null; // Attacking creature.
    if (hasKeyword(s, iid, 'cannotBlock')) return `${def.id} can't block`;
    if (target === undefined) return 'Choose an attacking creature to block';
    return checkBlock(s, iid, target);
  }

  switch (def.supportKind) {
    case 'permanent':
      return null;
    case 'attached':
      if (!combat) return 'Attach it to a creature during combat';
      if (target === undefined) return 'Choose a creature to attach it to';
      return checkAttach(s, iid, p, target);
    case 'instant':
      return combat ? null : "Instant supports can't start combat";
    default:
      return 'Unknown support kind';
  }
}

export function checkPlayCard(
  s: GameState,
  p: PlayerId,
  iid: InstanceId,
  target?: InstanceId,
): Illegal {
  const acting = checkActing(s, p);
  if (acting) return acting;
  if (!s.cards[iid]) return 'No such card';
  if (!player(s, p).hand.includes(iid)) return 'That card is not in your hand';
  const basics = checkPlayBasics(s, p, iid, target);
  if (basics) return basics;
  return getAbility(instance(s, iid).defId)?.canPlay?.(s, iid, p) ?? null;
}

/**
 * The targets this card can legally be played with: `[undefined]` if it's playable without one,
 * the valid targets if it needs one, or `[]` if it can't be played at all.
 */
export function playTargets(
  s: GameState,
  p: PlayerId,
  iid: InstanceId,
): (InstanceId | undefined)[] {
  if (!needsTarget(s, p, iid)) return checkPlayCard(s, p, iid) === null ? [undefined] : [];
  if (!s.combat) return [];
  const candidates =
    defOf(s, iid).type === 'creature'
      ? s.combat.attackers
      : s.players.flatMap((ps) => ps.battlefield).filter((c) => defOf(s, c).type === 'creature');
  return candidates.filter((t) => checkPlayCard(s, p, iid, t) === null);
}

export function checkDecide(
  s: GameState,
  p: PlayerId,
  cards: InstanceId[] = [],
  options: string[] = [],
): Illegal {
  if (isFinished(s)) return 'The game is over';
  const d = s.pending.decision;
  if (!d) return 'There is nothing to decide';
  if (d.player !== p) return 'It is not your choice';
  const picked: (InstanceId | string)[] = d.kind === 'cards' ? cards : options;
  const other: (InstanceId | string)[] = d.kind === 'cards' ? options : cards;
  if (other.length > 0) return `Choose ${d.kind}`;
  if (new Set(picked).size !== picked.length) return 'Duplicate choice';
  const allowed: readonly (string | number)[] = d.kind === 'cards' ? d.cards : d.options;
  if (picked.some((x) => !allowed.includes(x))) return 'That is not one of the choices';
  if (picked.length < d.min) return `Choose at least ${d.min}`;
  if (picked.length > d.max) return `Choose at most ${d.max}`;
  return null;
}

export function checkPass(s: GameState, p: PlayerId): Illegal {
  const acting = checkActing(s, p);
  if (acting) return acting;
  if (!s.combat) return 'You can only pass during combat';
  return null;
}

export function checkBuyShopCard(s: GameState, p: PlayerId, iid: InstanceId): Illegal {
  const main = checkMainPhase(s, p);
  if (main) return main;
  if (!player(s, p).shop.includes(iid)) return 'That card is not in your shop';
  const cost = costOf(s, iid);
  if (cost === null) return 'That card cannot be bought';
  if (player(s, p).currency < cost) return `Not enough currency (costs ${cost})`;
  return null;
}

function shopDiscardTier(s: GameState, iid: InstanceId): Tier | null {
  for (const tier of TIERS) if (s.shopDiscards[tier].includes(iid)) return tier;
  return null;
}

export function checkBuyFromShopDiscard(s: GameState, p: PlayerId, iid: InstanceId): Illegal {
  const main = checkMainPhase(s, p);
  if (main) return main;
  if (!s.turn.effects.some((e) => e.kind === 'freeTrade')) {
    return 'You can only buy from shop discard piles with Free trade';
  }
  const tier = shopDiscardTier(s, iid);
  if (tier === null) return 'That card is not in a shop discard pile';
  if (tier > effectiveShopLevel(s, p)) return `Your shop level is ${effectiveShopLevel(s, p)}`;
  const cost = costOf(s, iid)!;
  if (player(s, p).currency < cost) return `Not enough currency (costs ${cost})`;
  return null;
}

export function checkBuyBasic(s: GameState, p: PlayerId, cardId: string): Illegal {
  const main = checkMainPhase(s, p);
  if (main) return main;
  if (!s.rules.basicSupply.includes(cardId) || !hasCardDef(cardId)) {
    return 'That card is not in the basic supply';
  }
  const cost = getCardDef(cardId).cost;
  if (cost === null) return 'That card cannot be bought';
  if (player(s, p).currency < cost) return `Not enough currency (costs ${cost})`;
  return null;
}

/** Which ways of paying for a refresh are available right now (empty if none). */
export function refreshPayments(s: GameState, p: PlayerId): RefreshPayment[] {
  const ps = player(s, p);
  // A free refresh is always used first when available.
  if (ps.freeRefreshes > 0) return ['free'];
  const options: RefreshPayment[] = [];
  if (ps.currency >= s.rules.paidRefresh.currency) options.push('currency');
  // Paying life is not allowed if it would kill you.
  if (ps.life > s.rules.paidRefresh.life) options.push('life');
  return options;
}

export function checkRefreshShop(
  s: GameState,
  p: PlayerId,
  tier: number,
  payment: RefreshPayment,
): Illegal {
  const main = checkMainPhase(s, p);
  if (main) return main;
  if (!TIERS.includes(tier as never)) return 'No such shop tier';
  const level = effectiveShopLevel(s, p);
  if (tier > level) return `Your shop level is ${level}`;
  const payments = refreshPayments(s, p);
  if (payments.length === 0) return 'You cannot pay for another refresh';
  if (!payments.includes(payment)) {
    return payments.includes('free')
      ? 'Use your free refresh first'
      : `You cannot pay for a refresh with ${payment}`;
  }
  return null;
}

export function checkUpgradeShop(s: GameState, p: PlayerId): Illegal {
  const main = checkMainPhase(s, p);
  if (main) return main;
  if (player(s, p).shopLevel >= s.rules.maxShopLevel) return 'Your shop is at the maximum level';
  const cost = upgradeCost(s, p);
  if (player(s, p).currency < cost) return `Not enough currency (costs ${cost})`;
  return null;
}

export function checkWorship(s: GameState, p: PlayerId): Illegal {
  const main = checkMainPhase(s, p);
  if (main) return main;
  const leader = player(s, p).leader;
  const worship = leader === null ? undefined : getAbility(instance(s, leader).defId)?.worship;
  if (!worship) return 'Your leader cannot be worshipped';
  if (player(s, p).currency < worship.cost) return `Not enough currency (costs ${worship.cost})`;
  return null;
}

export function checkEndTurn(s: GameState, p: PlayerId): Illegal {
  const acting = checkActing(s, p);
  if (acting) return acting;
  if (s.combat) return 'Finish combat first: pass instead';
  return null;
}

export function checkAction(s: GameState, a: Action): Illegal {
  if (a.player !== 0 && a.player !== 1) return 'No such player';
  switch (a.type) {
    case 'playCard':
      return checkPlayCard(s, a.player, a.iid, a.target);
    case 'decide':
      return checkDecide(s, a.player, a.cards, a.options);
    case 'pass':
      return checkPass(s, a.player);
    case 'buyShopCard':
      return checkBuyShopCard(s, a.player, a.iid);
    case 'buyFromShopDiscard':
      return checkBuyFromShopDiscard(s, a.player, a.iid);
    case 'buyBasic':
      return checkBuyBasic(s, a.player, a.cardId);
    case 'refreshShop':
      return checkRefreshShop(s, a.player, a.tier, a.payment);
    case 'upgradeShop':
      return checkUpgradeShop(s, a.player);
    case 'worship':
      return checkWorship(s, a.player);
    case 'endTurn':
      return checkEndTurn(s, a.player);
    case 'concede':
      // Either player can concede at any time.
      return isFinished(s) ? 'The game is over' : null;
    case 'timeout':
      if (isFinished(s)) return 'The game is over';
      return awaitingPlayer(s) === a.player ? null : 'It is not your move';
    default:
      return 'Unknown action';
  }
}

/** Every valid answer to a decision, up to `limit` (picks of every allowed size, small first). */
export function decisionChoices(d: Decision, limit = 64): (InstanceId[] | string[])[] {
  const pool: (InstanceId | string)[] = d.kind === 'cards' ? d.cards : d.options;
  const out: (InstanceId | string)[][] = [];
  const pick = (start: number, size: number, acc: (InstanceId | string)[]) => {
    if (out.length >= limit) return;
    if (acc.length === size) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < pool.length; i++) pick(i + 1, size, [...acc, pool[i]!]);
  };
  for (let size = d.min; size <= d.max && out.length < limit; size++) pick(0, size, []);
  return out as (InstanceId[] | string[])[];
}

/** All legal actions for `p` (excluding `timeout`, which only the server submits). */
export function getLegalActions(s: GameState, p: PlayerId): Action[] {
  if (isFinished(s)) return [];
  const actions: Action[] = [{ type: 'concede', player: p }];
  if (awaitingPlayer(s) !== p) return actions;

  const decision = s.pending.decision;
  if (decision) {
    for (const choice of decisionChoices(decision)) {
      actions.push(
        decision.kind === 'cards'
          ? { type: 'decide', player: p, cards: choice as InstanceId[] }
          : { type: 'decide', player: p, options: choice as string[] },
      );
    }
    return actions;
  }

  const ps = player(s, p);
  for (const iid of ps.hand) {
    for (const target of playTargets(s, p, iid)) {
      actions.push(
        target === undefined
          ? { type: 'playCard', player: p, iid }
          : { type: 'playCard', player: p, iid, target },
      );
    }
  }

  if (s.combat) {
    actions.push({ type: 'pass', player: p });
    return actions;
  }

  for (const iid of ps.shop) {
    if (!checkBuyShopCard(s, p, iid)) actions.push({ type: 'buyShopCard', player: p, iid });
  }
  for (const tier of TIERS) {
    for (const iid of s.shopDiscards[tier]) {
      if (!checkBuyFromShopDiscard(s, p, iid)) {
        actions.push({ type: 'buyFromShopDiscard', player: p, iid });
      }
    }
  }
  for (const cardId of s.rules.basicSupply) {
    if (!checkBuyBasic(s, p, cardId)) actions.push({ type: 'buyBasic', player: p, cardId });
  }
  for (const payment of refreshPayments(s, p)) {
    for (const tier of TIERS) {
      if (tier <= effectiveShopLevel(s, p)) {
        actions.push({ type: 'refreshShop', player: p, tier, payment });
      }
    }
  }
  if (!checkUpgradeShop(s, p)) actions.push({ type: 'upgradeShop', player: p });
  if (!checkWorship(s, p)) actions.push({ type: 'worship', player: p });
  actions.push({ type: 'endTurn', player: p });
  return actions;
}

/** Convenience for UIs: can this card be played right now (with at least one valid target)? */
export function canPlay(s: GameState, p: PlayerId, iid: InstanceId): boolean {
  return playTargets(s, p, iid).length > 0;
}

export function canBuy(s: GameState, p: PlayerId, iid: InstanceId): boolean {
  return checkBuyShopCard(s, p, iid) === null;
}
