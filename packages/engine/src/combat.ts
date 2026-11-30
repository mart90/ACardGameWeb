import { defenseOf, hasKeyword, laneOutcome } from './combat-rules';
import { combatCardState, dealDamage } from './effects';
import type { BattlefieldExit, RemovalReason } from './events';
import { fire, pushFrame } from './flow';
import type { Ctx } from './ops';
import { emit, removeFrom } from './ops';
import { defOf, instance, player } from './queries';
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

/** Puts a token creature onto the battlefield as an attacking creature (Copy). */
export function addAttackingToken(ctx: Ctx, p: PlayerId, token: InstanceId): void {
  const combat = combatOf(ctx);
  player(ctx.s, p).battlefield.push(token);
  instance(ctx.s, token).enteredAt = ctx.s.seq++;
  combat.attackers.push(token);
  combat.blockers[token] = [];
  emit(ctx, { type: 'creatureAttacking', player: p, iid: token });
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
 * to another player's zone (Wololo); it then becomes theirs.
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

/** Resolves every lane, then queues end-of-combat triggers and cleanup. */
export function resolveLanes(ctx: Ctx): void {
  const combat = combatOf(ctx);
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
    if (outcome.blocked && hasKeyword(ctx.s, attacker, 'exileWhenBlocked')) {
      removeFromBattlefield(ctx, attacker, 'keyword', 'exile');
    }
  }

  pushFrame(ctx, 'core:cleanupCombat', { damage: total });
  fire(ctx, 'onCombatEnd');
}

/** The attacker's battlefield cards go to "played this turn"; the defender's to their discard. */
export function cleanupCombat(ctx: Ctx, damage: number): void {
  const combat = combatOf(ctx);
  for (const p of [combat.attacker, combat.defender]) {
    for (const iid of [...player(ctx.s, p).battlefield]) {
      if (player(ctx.s, p).battlefield.includes(iid))
        removeFromBattlefield(ctx, iid, 'combatEnded');
    }
  }
  ctx.s.combat = null;
  emit(ctx, { type: 'combatEnded', attacker: combat.attacker, damage });
}
