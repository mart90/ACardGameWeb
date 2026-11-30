import { shuffle } from './rng';
import type { GameEvent, LifeChangeCause } from './events';
import type { EndReason, GameState } from './state';
import { defOf, isFinished, player } from './queries';
import type { InstanceId, PlayerId, Tier } from './types';
import { isTier, opponentOf } from './types';

/**
 * Internal mutation helpers. They only ever run on a fresh clone inside the reducer or setup, and
 * they record what they did as events.
 */
export interface Ctx {
  s: GameState;
  events: GameEvent[];
}

export function emit(ctx: Ctx, event: GameEvent): void {
  ctx.events.push(event);
}

export function createInstance(ctx: Ctx, defId: string, owner: PlayerId | null): InstanceId {
  const iid = ctx.s.nextIid++;
  ctx.s.cards[iid] = { iid, defId, owner };
  return iid;
}

export function shuffleInPlace(ctx: Ctx, ids: InstanceId[]): void {
  const [out, rng] = shuffle(ids, ctx.s.rng);
  ctx.s.rng = rng;
  ids.splice(0, ids.length, ...out);
}

/** Removes `iid` from `zone`. Throws if it isn't there: that would be an engine bug. */
export function removeFrom(zone: InstanceId[], iid: InstanceId): void {
  const i = zone.indexOf(iid);
  if (i < 0) throw new Error(`Card ${iid} not found in expected zone`);
  zone.splice(i, 1);
}

/** Draws up to `n` cards, shuffling the discard pile into the deck whenever the deck runs out. */
export function drawCards(ctx: Ctx, p: PlayerId, n: number): InstanceId[] {
  const ps = player(ctx.s, p);
  const drawn: InstanceId[] = [];
  for (let i = 0; i < n; i++) {
    if (ps.deck.length === 0) {
      if (ps.discard.length === 0) break;
      const count = ps.discard.length;
      ps.deck = ps.discard;
      ps.discard = [];
      shuffleInPlace(ctx, ps.deck);
      emit(ctx, { type: 'deckReshuffled', player: p, count });
    }
    const iid = ps.deck.shift()!;
    ps.hand.push(iid);
    drawn.push(iid);
  }
  if (drawn.length > 0) {
    emit(ctx, { type: 'cardsDrawn', player: p, count: drawn.length, iids: drawn });
  }
  return drawn;
}

export function changeCurrency(ctx: Ctx, p: PlayerId, delta: number): void {
  if (delta === 0) return;
  const ps = player(ctx.s, p);
  ps.currency += delta;
  emit(ctx, { type: 'currencyChanged', player: p, delta, total: ps.currency });
}

export function changeLife(
  ctx: Ctx,
  p: PlayerId,
  delta: number,
  cause: LifeChangeCause,
  source?: InstanceId,
): void {
  if (delta === 0 || isFinished(ctx.s)) return;
  const ps = player(ctx.s, p);
  ps.life += delta;
  emit(ctx, {
    type: 'lifeChanged',
    player: p,
    delta,
    life: ps.life,
    cause,
    ...(source === undefined ? {} : { source }),
  });
  // Checked after every life change, so self-inflicted loss can't leave a player at <= 0 (bug A11).
  if (ps.life <= 0) endGame(ctx, opponentOf(p), 'life');
}

export function endGame(ctx: Ctx, winner: PlayerId, reason: EndReason): void {
  if (isFinished(ctx.s)) return;
  ctx.s.status = { kind: 'finished', winner, reason };
  emit(ctx, { type: 'gameEnded', winner, reason });
}

function shopTierOf(ctx: Ctx, iid: InstanceId): Tier {
  const cost = defOf(ctx.s, iid).cost;
  if (cost === null || !isTier(cost)) throw new Error(`Card ${iid} has no shop tier`);
  return cost;
}

/**
 * Puts the current shop into the shop discards (by each card's cost) and deals a new shop from
 * the chosen tier. If that pile runs out, its discard pile is shuffled in to form a new pile.
 */
export function replaceShop(
  ctx: Ctx,
  p: PlayerId,
  tier: Tier,
  payment: GameEventPaymentKind,
): void {
  const { s } = ctx;
  const ps = player(s, p);
  const discarded = ps.shop;
  for (const iid of discarded) s.shopDiscards[shopTierOf(ctx, iid)].push(iid);
  ps.shop = [];

  const pile = s.shopPiles[tier];
  for (let i = 0; i < s.rules.shopSize; i++) {
    if (pile.length === 0) {
      const discard = s.shopDiscards[tier];
      if (discard.length === 0) break;
      pile.push(...discard.splice(0));
      shuffleInPlace(ctx, pile);
      emit(ctx, { type: 'shopPileReshuffled', tier, count: pile.length });
    }
    ps.shop.push(pile.shift()!);
  }

  emit(ctx, {
    type: 'shopRefreshed',
    player: p,
    tier,
    payment,
    discarded,
    dealt: [...ps.shop],
  });
}

type GameEventPaymentKind = Extract<GameEvent, { type: 'shopRefreshed' }>['payment'];
