import { getAbility } from './abilities/registry';
import type { Action } from './actions';
import { getCardDef } from './cards/library';
import { passPriority } from './combat';
import { leaderAbility } from './effects';
import type { GameEvent } from './events';
import { drain, fire, resolveDecision } from './flow';
import { trackKnowledge } from './knowledge';
import { checkAction, decisionChoices } from './legal';
import type { Ctx } from './ops';
import {
  changeCurrency,
  changeLife,
  createInstance,
  drawCards,
  emit,
  endGame,
  removeFrom,
  replaceShop,
} from './ops';
import { playCard } from './play';
import { costOf, instance, isFinished, player, upgradeCost } from './queries';
import type { GameState } from './state';
import type { InstanceId, PlayerId, Tier } from './types';
import { opponentOf, TIERS } from './types';

export type ActionResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: string };

/**
 * The only way to change a game. Pure: the input state is never modified. Illegal actions are
 * rejected with a reason and no state change.
 */
export function applyAction(state: GameState, action: Action): ActionResult {
  const illegal = checkAction(state, action);
  if (illegal) return { ok: false, error: illegal };

  // A JSON round-trip clone: cheap at this state size, needs no host globals, and fails fast if
  // anything non-serializable ever sneaks into the state.
  const ctx: Ctx = { s: JSON.parse(JSON.stringify(state)) as GameState, events: [] };
  const p = action.player;

  switch (action.type) {
    case 'playCard':
      playCard(ctx, p, action.iid, action.target);
      break;
    case 'decide':
      resolveDecision(ctx, { cards: action.cards ?? [], options: action.options ?? [] });
      break;
    case 'pass':
      passPriority(ctx, p);
      break;
    case 'buyShopCard':
      buy(ctx, p, action.iid, 'shop');
      break;
    case 'buyFromShopDiscard':
      buy(ctx, p, action.iid, 'shopDiscard');
      break;
    case 'buyBasic':
      buy(ctx, p, createInstance(ctx, action.cardId, null), 'supply');
      break;
    case 'refreshShop':
      refreshShop(ctx, p, action.tier, action.payment);
      break;
    case 'upgradeShop':
      upgradeShop(ctx, p);
      break;
    case 'worship':
      worship(ctx, p);
      break;
    case 'endTurn':
      endTurn(ctx, p);
      break;
    case 'concede':
      endGame(ctx, opponentOf(p), 'concede');
      break;
    case 'timeout':
      timeOut(ctx, p);
      break;
  }

  drain(ctx);
  trackKnowledge(ctx.s, ctx.events);
  return { ok: true, state: ctx.s, events: ctx.events };
}

/**
 * The player's clock ran out. Nothing is lost: the game does the least it can for them and moves
 * on. A pending decision gets its first valid answer (the fewest picks allowed), in combat they
 * pass, and otherwise their turn ends.
 */
function timeOut(ctx: Ctx, p: PlayerId): void {
  const { s } = ctx;
  emit(ctx, { type: 'timedOut', player: p });
  const decision = s.pending.decision;
  if (decision) {
    const [choice = []] = decisionChoices(decision, 1);
    resolveDecision(
      ctx,
      decision.kind === 'cards'
        ? { cards: choice as InstanceId[], options: [] }
        : { cards: [], options: choice as string[] },
    );
  } else if (s.combat) {
    passPriority(ctx, p);
  } else {
    endTurn(ctx, p);
  }
}

function buy(
  ctx: Ctx,
  p: PlayerId,
  iid: InstanceId,
  source: 'shop' | 'supply' | 'shopDiscard',
): void {
  const { s } = ctx;
  const ps = player(s, p);
  const cost = source === 'supply' ? getCardDef(instance(s, iid).defId).cost! : costOf(s, iid)!;
  if (source === 'shop') removeFrom(ps.shop, iid);
  if (source === 'shopDiscard') {
    for (const tier of TIERS) {
      if (s.shopDiscards[tier].includes(iid)) removeFrom(s.shopDiscards[tier], iid);
    }
  }
  instance(s, iid).owner = p;
  ps.discard.push(iid);
  ps.bought.push(instance(s, iid).defId);
  changeCurrency(ctx, p, -cost);
  emit(ctx, { type: 'cardBought', player: p, iid, defId: instance(s, iid).defId, cost, source });
  getAbility(instance(s, iid).defId)?.onBuy?.(ctx, iid, p, cost);
  fire(ctx, 'onCardBought', [iid, p]);
}

function refreshShop(
  ctx: Ctx,
  p: PlayerId,
  tier: Tier,
  payment: 'free' | 'currency' | 'life',
): void {
  const ps = player(ctx.s, p);
  const price = ctx.s.rules.paidRefresh;
  if (payment === 'free') ps.freeRefreshes--;
  else if (payment === 'currency') changeCurrency(ctx, p, -price.currency);
  else changeLife(ctx, p, -price.life, 'refresh');
  replaceShop(ctx, p, tier, payment);
}

function upgradeShop(ctx: Ctx, p: PlayerId): void {
  const ps = player(ctx.s, p);
  const cost = upgradeCost(ctx.s, p);
  changeCurrency(ctx, p, -cost);
  ps.shopLevel = (ps.shopLevel + 1) as Tier;
  emit(ctx, { type: 'shopUpgraded', player: p, level: ps.shopLevel, cost });
}

function worship(ctx: Ctx, p: PlayerId): void {
  const leader = player(ctx.s, p).leader!;
  const { cost, countersToWin } = getAbility(instance(ctx.s, leader).defId)!.worship!;
  changeCurrency(ctx, p, -cost);
  const card = instance(ctx.s, leader);
  card.counters = (card.counters ?? 0) + 1;
  emit(ctx, { type: 'worshipped', player: p, counters: card.counters });
  if (card.counters >= countersToWin) endGame(ctx, p, 'alternateWin');
}

function endTurn(ctx: Ctx, p: PlayerId): void {
  const { s } = ctx;
  const ps = player(s, p);

  // Leader effects at the end of the turn (Gandhi).
  const leader = ps.leader;
  if (leader !== null) {
    getAbility(instance(s, leader).defId)?.atEndOfTurn?.(ctx, leader, p);
    if (isFinished(s)) return;
  }

  // What this turn's plays and buys were, for the board to show during the opponent's turn.
  ps.lastTurn = { played: ps.played.map((iid) => instance(s, iid).defId), bought: ps.bought };
  ps.bought = [];

  // 1. Cards played this turn go to the discard pile.
  if (ps.played.length > 0) {
    const iids = ps.played;
    ps.discard.push(...iids);
    ps.played = [];
    emit(ctx, { type: 'cardsDiscarded', player: p, iids, from: 'played' });
  }

  // 2. Fatigue: lose life for every card in hand above the limit.
  const excess = ps.hand.length - s.rules.fatigueHandLimit;
  if (excess > 0) {
    changeLife(ctx, p, -excess, 'fatigue');
    if (isFinished(s)) return;
  }

  // 3. Draw. The starting player draws fewer at the end of the very first turn; Machiavelli adds one.
  const base = s.turnNumber === 1 ? s.rules.firstTurnDraw : s.rules.drawPerTurn;
  drawCards(ctx, p, base + (leaderAbility(s, p)?.endTurnDrawBonus ?? 0));

  // 4. Unspent currency is lost.
  ps.currency = 0;

  emit(ctx, { type: 'turnEnded', player: p });
  s.turnNumber++;
  startTurn(ctx, opponentOf(p));
}

/** Start-of-turn bookkeeping. Also used by setup for the first turn. */
export function startTurn(ctx: Ctx, p: PlayerId): void {
  const ps = player(ctx.s, p);
  ctx.s.turnPlayer = p;
  // Turn effects (Merchant, Free trade) end with the turn.
  ctx.s.turn = { currencyPlayed: [], effects: [] };
  ps.currency = 0;
  ps.attackedThisTurn = false;
  // Granted at the start of the turn, so both players get one on their first turn (bug A14).
  ps.freeRefreshes = ctx.s.rules.freeRefreshesPerTurn;
  emit(ctx, { type: 'turnStarted', player: p, turnNumber: ctx.s.turnNumber });
  fire(ctx, 'onTurnStart', [p]);
}
