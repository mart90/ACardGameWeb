import { getAbility } from './abilities/registry';
import type { Ability } from './abilities/types';
import type { ZoneName } from './events';
import { fire } from './flow';
import type { Ctx } from './ops';
import { changeLife, createInstance, drawCards, emit, removeFrom } from './ops';
import { defOf, instance, player } from './queries';
import type { CombatCardState, GameState } from './state';
import type { InstanceId, PlayerId, Tier } from './types';
import { opponentOf } from './types';

// Helpers for card abilities. Everything that changes state goes through these so it is
// recorded as events.

export function ownerOf(s: GameState, iid: InstanceId): PlayerId {
  const owner = instance(s, iid).owner;
  if (owner === null) throw new Error(`Card ${iid} has no owner`);
  return owner;
}

export function leaderAbility(s: GameState, p: PlayerId): Ability | undefined {
  const leader = player(s, p).leader;
  return leader === null ? undefined : getAbility(instance(s, leader).defId);
}

/** Draw caused by a card effect: Shakespeare adds to draws of two or more. */
export function drawFromEffect(ctx: Ctx, p: PlayerId, n: number): InstanceId[] {
  if (n <= 0) return [];
  const bonus = n >= 2 ? (leaderAbility(ctx.s, p)?.effectDrawBonus ?? 0) : 0;
  return drawCards(ctx, p, n + bonus);
}

/**
 * Damage from `from`'s card or creature to player `to`. Any damage to a player gets their
 * opponent's leader bonus, whatever its source (Attila the Hun). Returns the damage actually dealt.
 */
export function dealDamage(
  ctx: Ctx,
  from: PlayerId,
  to: PlayerId,
  amount: number,
  source: InstanceId,
  cause: 'damage' | 'combat' = 'damage',
): number {
  if (amount <= 0) return 0;
  const bonus = leaderAbility(ctx.s, opponentOf(to))?.damageBonus ?? 0;
  const total = amount + bonus;
  changeLife(ctx, to, -total, cause, source);
  return total;
}

/** Gaining life fires "whenever you gain life" triggers (Socrates). */
export function gainLife(ctx: Ctx, p: PlayerId, amount: number, source: InstanceId): void {
  if (amount <= 0) return;
  changeLife(ctx, p, amount, 'effect', source);
  fire(ctx, 'onLifeGained', [p]);
}

export function loseLife(ctx: Ctx, p: PlayerId, amount: number, source: InstanceId): void {
  if (amount > 0) changeLife(ctx, p, -amount, 'effect', source);
}

export interface ZoneRef {
  zone: ZoneName;
  player?: PlayerId;
  tier?: Tier;
}

function zoneArray(s: GameState, ref: ZoneRef): InstanceId[] {
  switch (ref.zone) {
    case 'exile':
      return s.exile;
    case 'shopPile':
      return s.shopPiles[ref.tier!];
    case 'shopDiscard':
      return s.shopDiscards[ref.tier!];
    case 'setAside':
      return s.combat!.setAside;
    default:
      return player(s, ref.player!)[ref.zone];
  }
}

/** Moves a card between zones (not to or from the battlefield: see removeFromBattlefield). */
export function moveCard(
  ctx: Ctx,
  iid: InstanceId,
  from: ZoneRef,
  to: ZoneRef,
  position: 'top' | 'bottom' = 'bottom',
): void {
  removeFrom(zoneArray(ctx.s, from), iid);
  const dest = zoneArray(ctx.s, to);
  if (position === 'top') dest.unshift(iid);
  else dest.push(iid);
  emit(ctx, {
    type: 'cardMoved',
    player: instance(ctx.s, iid).owner,
    iid,
    defId: instance(ctx.s, iid).defId,
    from: from.zone,
    to: to.zone,
  });
}

/** Creates a new card for `p` (Silver, Gold, The Messiah, …). */
export function gainCard(
  ctx: Ctx,
  p: PlayerId,
  defId: string,
  to: 'discard' | 'hand' = 'discard',
): InstanceId {
  const iid = createInstance(ctx, defId, p);
  player(ctx.s, p)[to].push(iid);
  emit(ctx, { type: 'cardGained', player: p, iid, defId, to });
  return iid;
}

export function discardFromHand(ctx: Ctx, p: PlayerId, iid: InstanceId): void {
  moveCard(ctx, iid, { zone: 'hand', player: p }, { zone: 'discard', player: p });
  getAbility(instance(ctx.s, iid).defId)?.onDiscard?.(ctx, iid, p);
}

export function exileFromHand(ctx: Ctx, p: PlayerId, iid: InstanceId): void {
  moveCard(ctx, iid, { zone: 'hand', player: p }, { zone: 'exile' });
}

export function combatCardState(ctx: Ctx, iid: InstanceId): CombatCardState {
  const combat = ctx.s.combat;
  if (!combat) throw new Error('No combat in progress');
  return (combat.cardState[iid] ??= {});
}

/** Temporary stat change until the end of combat. */
export function addTempStats(
  ctx: Ctx,
  creature: InstanceId,
  power: number,
  defense: number,
  source: InstanceId,
): void {
  const st = combatCardState(ctx, creature);
  st.power = (st.power ?? 0) + power;
  st.defense = (st.defense ?? 0) + defense;
  emit(ctx, { type: 'creatureModified', iid: creature, power, defense, source });
}

/** Creatures on the battlefield, optionally only those of `p`. */
export function creaturesInPlay(s: GameState, p?: PlayerId): InstanceId[] {
  const sides = p === undefined ? s.players : [player(s, p)];
  return sides.flatMap((ps) => ps.battlefield).filter((iid) => defOf(s, iid).type === 'creature');
}

/** Supports on the battlefield (global and attached). */
export function supportsInPlay(s: GameState): InstanceId[] {
  return s.players
    .flatMap((ps) => ps.battlefield)
    .filter((iid) => defOf(s, iid).type === 'support');
}

/** The creature an attached support is on, if any. */
export function hostOf(s: GameState, support: InstanceId): InstanceId | null {
  for (const [host, list] of Object.entries(s.combat?.attachments ?? {})) {
    if (list.includes(support)) return Number(host);
  }
  return null;
}

export { opponentOf };
