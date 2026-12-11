import { getAbility } from './abilities/registry';
import { defenseOf, hasKeyword, laneOutcome, powerOf } from './combat-rules';
import { combatCardState, creaturesInPlay, dealDamage, gainLife } from './effects';
import type { BattlefieldExit, RemovalReason } from './events';
import { fire, pushFrame } from './flow';
import type { Ctx } from './ops';
import { emit, removeFrom } from './ops';
import { activeSources, defOf, instance, player } from './queries';
import type { CombatState } from './state';
import type { InstanceId, PlayerId } from './types';
import { opponentOf } from './types';

function combatOf(ctx: Ctx): CombatState {
  const combat = ctx.s.combat;
  if (!combat) throw new Error('No combat in progress');
  return combat;
}

export function startCombat(ctx: Ctx, attacker: PlayerId): CombatState {
  const defender = opponentOf(attacker);
  const combat: CombatState = {
    attacker,
    defender,
    priority: attacker,
    lastActionWasPass: false,
    attackers: [],
    blockers: {},
    attachments: {},
    cardState: {},
    noReplay: [],
    attackerCreaturesPlayed: 0,
    setAside: [],
  };
  ctx.s.combat = combat;
  player(ctx.s, attacker).attackedThisTurn = true;
  emit(ctx, { type: 'combatStarted', attacker, defender });
  return combat;
}

/** Moves a creature or non-instant support from hand onto the battlefield. */
export function placeOnBattlefield(
  ctx: Ctx,
  p: PlayerId,
  iid: InstanceId,
  target?: InstanceId,
): void {
  const combat = combatOf(ctx);
  const ps = player(ctx.s, p);
  const def = defOf(ctx.s, iid);

  removeFrom(ps.hand, iid);
  ps.battlefield.push(iid);
  instance(ctx.s, iid).enteredAt = ctx.s.seq++;

  if (def.type === 'creature') {
    if (p === combat.attacker) {
      combat.attackers.push(iid);
      combat.blockers[iid] = [];
      combat.attackerCreaturesPlayed++;
      emit(ctx, { type: 'creatureAttacking', player: p, iid });
    } else {
      combat.blockers[target!]!.push(iid);
      emit(ctx, { type: 'blockDeclared', player: p, blocker: iid, attacker: target! });
    }
  } else if (def.supportKind === 'attached') {
    (combat.attachments[target!] ??= []).push(iid);
    emit(ctx, { type: 'supportAttached', player: p, support: iid, creature: target! });
  } else {
    emit(ctx, { type: 'supportInPlay', player: p, iid });
  }
}

/**
 * Imitate enters play as a copy of a unit (`defId`): attacking, or blocking `blocks` for the
 * defender. It becomes that unit until it leaves the battlefield, and the unit's "when you play
 * this" effect runs. It comes from the resolved instant supports set aside this combat.
 */
export function enterAsCopy(
  ctx: Ctx,
  p: PlayerId,
  iid: InstanceId,
  defId: string,
  of: InstanceId,
  blocks?: InstanceId,
): void {
  const combat = combatOf(ctx);
  const ps = player(ctx.s, p);
  const card = instance(ctx.s, iid);
  removeFrom(combat.setAside, iid);
  card.printedId ??= card.defId;
  card.defId = defId;
  ps.battlefield.push(iid);
  card.enteredAt = ctx.s.seq++;
  emit(ctx, { type: 'enteredAsCopy', player: p, iid, defId, of });
  if (blocks === undefined) {
    combat.attackers.push(iid);
    combat.blockers[iid] = [];
    emit(ctx, { type: 'creatureAttacking', player: p, iid });
  } else {
    combat.blockers[blocks]!.push(iid);
    emit(ctx, { type: 'blockDeclared', player: p, blocker: iid, attacker: blocks });
  }
  getAbility(defId)?.onPlay?.(ctx, iid, p);
}

export function passPriority(ctx: Ctx, p: PlayerId): void {
  const combat = combatOf(ctx);
  emit(ctx, { type: 'passed', player: p });
  if (combat.lastActionWasPass) {
    // Both passed: resolve. "Just before it resolves" triggers run first.
    pushFrame(ctx, 'core:resolveCombat');
    fire(ctx, 'beforeResolution');
  } else {
    combat.lastActionWasPass = true;
    combat.priority = opponentOf(p);
  }
}

/** Where a card goes when it leaves the battlefield, unless an effect says otherwise. */
function defaultExit(ctx: Ctx, iid: InstanceId): BattlefieldExit {
  return instance(ctx.s, iid).owner === combatOf(ctx).attacker ? 'played' : 'discard';
}

/**
 * Takes a card off the battlefield, together with anything attached to it. If an attacking
 * creature leaves, its blockers leave too (as in the legacy rules). `toPlayer` sends the card
 * to another player's zone (Charm); it then becomes theirs.
 */
export function removeFromBattlefield(
  ctx: Ctx,
  iid: InstanceId,
  reason: RemovalReason,
  to: BattlefieldExit = defaultExit(ctx, iid),
  toPlayer?: PlayerId,
): void {
  const combat = combatOf(ctx);

  for (const a of [...(combat.attachments[iid] ?? [])]) {
    removeFromBattlefield(ctx, a, 'followedHost');
  }
  delete combat.attachments[iid];

  if (combat.attackers.includes(iid)) {
    removeFrom(combat.attackers, iid);
    for (const b of [...combat.blockers[iid]!]) removeFromBattlefield(ctx, b, 'followedHost');
    delete combat.blockers[iid];
  }
  for (const list of Object.values(combat.blockers)) {
    if (list.includes(iid)) removeFrom(list, iid);
  }
  for (const list of Object.values(combat.attachments)) {
    if (list.includes(iid)) removeFrom(list, iid);
  }
  delete combat.cardState[iid];

  const card = instance(ctx.s, iid);
  const owner = card.owner!;
  removeFrom(player(ctx.s, owner).battlefield, iid);
  card.enteredAt = undefined;
  // A copy (Imitate) is its own card again once it leaves.
  if (card.printedId !== undefined) {
    card.defId = card.printedId;
    delete card.printedId;
  }

  // Tokens stop existing when they leave the battlefield.
  const dest: BattlefieldExit = card.token ? 'gone' : to;
  const newOwner = toPlayer ?? owner;
  if (dest === 'gone') delete ctx.s.cards[iid];
  else if (dest === 'exile') ctx.s.exile.push(iid);
  else {
    card.owner = newOwner;
    player(ctx.s, newOwner)[dest].push(iid);
  }
  emit(ctx, { type: 'leftBattlefield', player: owner, iid, to: dest, reason });
}

/** Removes every creature whose defense is 0 or below, repeating until none are left. */
export function removeDeadCreatures(ctx: Ctx): void {
  if (!ctx.s.combat) return;
  for (;;) {
    const dead = ctx.s.players
      .flatMap((ps) => ps.battlefield)
      .find((iid) => defOf(ctx.s, iid).type === 'creature' && defenseOf(ctx.s, iid) <= 0);
    if (dead === undefined) return;
    removeFromBattlefield(ctx, dead, 'died');
  }
}

/**
 * Combat resolves. Devotion comes first, so its life is gained before any combat damage: each
 * unit with devotion (oldest first) gains its owner life equal to its power. The lanes are queued
 * underneath, so "whenever you gain life" triggers (Socrates) run before them.
 */
export function resolveCombat(ctx: Ctx): void {
  pushFrame(ctx, 'core:resolveLanes');
  const devoted = creaturesInPlay(ctx.s)
    .filter((u) => hasKeyword(ctx.s, u, 'devotion'))
    .sort((a, b) => (instance(ctx.s, a).enteredAt ?? 0) - (instance(ctx.s, b).enteredAt ?? 0))
    .map((u) => ({ u, owner: instance(ctx.s, u).owner!, power: powerOf(ctx.s, u) }));
  for (const { u, owner, power } of devoted) gainLife(ctx, owner, power, u);
}

/**
 * Resolves every lane, then runs "after every lane" effects (Flanking). The "just after combat
 * resolves" step is queued first, so triggers from the lanes ("whenever you gain life") run
 * before it.
 */
export function resolveLanes(ctx: Ctx): void {
  const combat = combatOf(ctx);
  const after: { damage: number } = { damage: 0 };
  pushFrame(ctx, 'core:afterResolution', after);
  let total = 0;

  for (const attacker of [...combat.attackers]) {
    if (!combat.attackers.includes(attacker)) continue;
    const outcome = laneOutcome(ctx.s, attacker);
    emit(ctx, { type: 'laneResolved', outcome });
    if (outcome.damage > 0) {
      const dealt = dealDamage(
        ctx,
        combat.attacker,
        combat.defender,
        outcome.damage,
        attacker,
        'combat',
      );
      total += dealt;
      combatCardState(ctx, attacker).dealtDamage = true;
    }
    if (!outcome.blocked) combatCardState(ctx, attacker).unblocked = true;
    if (outcome.blocked) {
      for (const b of outcome.blockers) combatCardState(ctx, b).blockedPower = outcome.power;
    }
    for (const unit of [attacker, ...outcome.blockers]) {
      getAbility(instance(ctx.s, unit).defId)?.atResolution?.(ctx, unit);
    }
    if (outcome.blocked && hasKeyword(ctx.s, attacker, 'exileWhenBlocked')) {
      removeFromBattlefield(ctx, attacker, 'keyword', 'exile');
    }
  }

  for (const src of activeSources(ctx.s)) {
    getAbility(instance(ctx.s, src).defId)?.afterLanes?.(ctx, src);
  }
  after.damage = total;
}

/** Queues the "just after combat resolves" triggers (last in, first out), then cleanup. */
export function afterResolution(ctx: Ctx, damage: number): void {
  pushFrame(ctx, 'core:cleanupCombat', { damage });
  fire(ctx, 'afterResolution');
}

/**
 * The attacker's battlefield cards go to "played this turn"; the defender's to their discard.
 * Creatures marked to return (Vigilance) go to their owner's hand instead. Resolved instant
 * supports follow the same split.
 */
export function cleanupCombat(ctx: Ctx, damage: number): void {
  const combat = combatOf(ctx);
  for (const p of [combat.attacker, combat.defender]) {
    for (const iid of [...player(ctx.s, p).battlefield]) {
      if (!player(ctx.s, p).battlefield.includes(iid)) continue;
      if (combat.cardState[iid]?.returnToHand) removeFromBattlefield(ctx, iid, 'effect', 'hand');
      else removeFromBattlefield(ctx, iid, 'combatEnded');
    }
  }
  for (const iid of combat.setAside) {
    const card = instance(ctx.s, iid);
    const p = card.owner!;
    const to = p === combat.attacker ? 'played' : 'discard';
    player(ctx.s, p)[to].push(iid);
    emit(ctx, { type: 'cardMoved', player: p, iid, defId: card.defId, from: 'setAside', to });
  }
  combat.setAside = [];
  ctx.s.combat = null;
  emit(ctx, { type: 'combatEnded', attacker: combat.attacker, damage });
}
