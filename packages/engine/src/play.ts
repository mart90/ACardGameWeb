import { getAbility } from './abilities/registry';
import { placeOnBattlefield, removeDeadCreatures, startCombat } from './combat';
import { fire, pushFrame } from './flow';
import type { Ctx } from './ops';
import { changeCurrency, emit, removeFrom } from './ops';
import { currencyValueOf, defOf, instance, player } from './queries';
import type { InstanceId, PlayerId } from './types';
import { opponentOf } from './types';

/**
 * Plays a card from hand. Legality (including any target) has already been checked.
 *
 * Order: the card moves to its zone, "when you play a card" triggers are queued, then the
 * card's own on-play effect runs (and may ask for decisions). Queued work resolves on top of
 * `core:afterPlay`, which hands combat priority to the other player once everything is done.
 */
export function playCard(ctx: Ctx, p: PlayerId, iid: InstanceId, target?: InstanceId): void {
  const ps = player(ctx.s, p);
  const def = defOf(ctx.s, iid);
  pushFrame(ctx, 'core:afterPlay', { player: p });

  const startsCombat = (def.type === 'creature' || def.type === 'support') && !ctx.s.combat;
  if (startsCombat) startCombat(ctx, p);
  emit(ctx, {
    type: 'cardPlayed',
    player: p,
    iid,
    defId: def.id,
    ...(target === undefined ? {} : { target }),
  });

  switch (def.type) {
    case 'currency': {
      const value = currencyValueOf(ctx.s, iid, p);
      removeFrom(ps.hand, iid);
      ps.played.push(iid);
      ctx.s.turn.currencyPlayed.push({ iid, value });
      changeCurrency(ctx, p, value);
      break;
    }
    case 'action':
      removeFrom(ps.hand, iid);
      ps.played.push(iid);
      break;
    case 'leader':
      removeFrom(ps.hand, iid);
      // The previous leader is removed from the game.
      if (ps.leader !== null) {
        const old = ps.leader;
        instance(ctx.s, old).enteredAt = undefined;
        ctx.s.exile.push(old);
        emit(ctx, { type: 'cardExiled', player: p, iid: old, defId: instance(ctx.s, old).defId });
      }
      ps.leader = iid;
      instance(ctx.s, iid).enteredAt = ctx.s.seq++;
      break;
    case 'creature':
      placeOnBattlefield(ctx, p, iid, target);
      break;
    case 'support':
      if (def.supportKind === 'instant') {
        // Instant supports resolve and leave: the attacker's to "played this turn", the
        // defender's to their discard pile.
        removeFrom(ps.hand, iid);
        (ctx.s.combat!.attacker === p ? ps.played : ps.discard).push(iid);
      } else {
        placeOnBattlefield(ctx, p, iid, target);
      }
      break;
  }

  if (startsCombat) fire(ctx, 'onCombatStart');
  fire(ctx, 'onCardPlayed', [iid, p]);
  getAbility(def.id)?.onPlay?.(ctx, iid, p);
}

/** Runs once a play has fully resolved. */
export function afterPlay(ctx: Ctx, p: PlayerId): void {
  const combat = ctx.s.combat;
  if (!combat) return;
  removeDeadCreatures(ctx);
  combat.lastActionWasPass = false;
  combat.priority = opponentOf(p);
}
