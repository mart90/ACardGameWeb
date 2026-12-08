import { enterAsCopy, removeFromBattlefield } from '../combat';
import { checkBlock, isOnBattlefield, powerOf, subtypesOf, unaffectedBy } from '../combat-rules';
import {
  combatCardState,
  creaturesInPlay,
  dealDamage,
  drawFromEffect,
  gainCard,
  gainLife,
  hostOf,
  ownerOf,
  supportsInPlay,
} from '../effects';
import { defOf, instance } from '../queries';
import type { GameState } from '../state';
import type { InstanceId, PlayerId } from '../types';
import { opponentOf } from '../types';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

/** "Their owners discard them". A target may already have gone: a blocker follows its attacker. */
const discardTargets: NonNullable<Ability['handlers']>[string] = (ctx, _data, choice) => {
  for (const t of choice.cards) {
    if (isOnBattlefield(ctx.s, t)) removeFromBattlefield(ctx, t, 'effect', 'discard');
  }
};

/** Units in play that the support `me` can choose (Falcon can't be chosen by enemy supports). */
const unitsFor = (s: GameState, me: InstanceId) =>
  creaturesInPlay(s).filter((c) => !unaffectedBy(s, c, me));

const needUnit = (s: GameState, me: InstanceId) =>
  unitsFor(s, me).length > 0 ? null : 'There is no unit in play you can choose';

/**
 * The units Imitate (`me`, played by `p`) can copy: any unit in play for the attacker; for the
 * defender, only units whose copy could block one of the attackers.
 */
function copyCandidates(s: GameState, me: InstanceId, p: PlayerId): InstanceId[] {
  const combat = s.combat;
  if (!combat) return [];
  const units = creaturesInPlay(s);
  if (combat.attacker === p) return units;
  return units.filter((u) =>
    combat.attackers.some((a) => checkBlock(s, me, a, instance(s, u).defId) === null),
  );
}

export const SUPPORTS: Record<string, Ability> = {
  // Rage, Inspiration, Wings and Siege engineers are pure data (see the card library).

  // Just before combat resolves, so the life comes before any combat damage.
  lifelink: {
    beforeResolution(ctx, me) {
      const host = hostOf(ctx.s, me);
      if (host !== null) gainLife(ctx, ownerOf(ctx.s, me), powerOf(ctx.s, host), me);
    },
  },

  blacksmith: {
    statMod: (s, me, c) => (ownerOf(s, c) === ownerOf(s, me) ? { power: 1 } : null),
  },

  rout: {
    canPlay: needUnit,
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: unitsFor(ctx.s, me),
        min: 1,
        max: 1,
        then: 'return',
      });
    },
    handlers: {
      return(ctx, _data, choice) {
        for (const t of choice.cards) {
          removeFromBattlefield(ctx, t, 'effect', 'hand');
          ctx.s.combat!.noReplay.push(t);
        }
      },
    },
  },

  // Attacking creatures have -2 power, whoever played it.
  wall: {
    statMod: (s, _me, c) =>
      s.combat && ownerOf(s, c) === s.combat.attacker ? { power: -2 } : null,
  },

  cancel: {
    canPlay: (s) => (supportsInPlay(s).length > 0 ? null : 'There are no supports in play'),
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: supportsInPlay(ctx.s),
        min: 1,
        max: 1,
        then: 'discard',
      });
    },
    handlers: { discard: discardTargets },
  },

  // The creature goes back to hand when combat is cleaned up, after every end-of-combat effect
  // (an Archer with Vigilance still deals its damage).
  vigilance: {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      if (host !== null) combatCardState(ctx, host).returnToHand = true;
    },
  },

  // Imitate: this enters play as a copy of a unit in play (either side's) for the rest of
  // combat. It copies the unit's definition only (base stats, keywords and text), not attached
  // supports or temporary changes, and the unit's "when you play this" effect runs. The defender
  // then blocks with it as with any unit, choosing the attacker after the unit to copy.
  copy: {
    canPlay(s, me, p) {
      return copyCandidates(s, me, p).length > 0 ? null : 'There is no unit to copy';
    },
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: copyCandidates(ctx.s, me, p),
        min: 1,
        max: 1,
        then: 'copy',
      });
    },
    handlers: {
      copy(ctx, data, choice) {
        const p = who(data);
        const of = choice.cards[0]!;
        const defId = instance(ctx.s, of).defId;
        if (ctx.s.combat!.attacker === p) {
          enterAsCopy(ctx, p, self(data), defId, of);
          return;
        }
        chooseCards(ctx, {
          self: self(data),
          player: p,
          cards: ctx.s.combat!.attackers.filter(
            (a) => checkBlock(ctx.s, self(data), a, defId) === null,
          ),
          min: 1,
          max: 1,
          then: 'block',
          data: { defId, of },
        });
      },
      block(ctx, data, choice) {
        const { defId, of } = data as { defId: string; of: InstanceId };
        enterAsCopy(ctx, who(data), self(data), defId, of, choice.cards[0]!);
      },
    },
  },

  volley: {
    statMod: (s, me, c) => (ownerOf(s, c) !== ownerOf(s, me) ? { defense: -1 } : null),
  },

  snipe: {
    canPlay: needUnit,
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: unitsFor(ctx.s, me),
        min: 1,
        max: 1,
        then: 'discard',
      });
    },
    handlers: { discard: discardTargets },
  },

  // Draw a card for each unique type (subtype: infantry, cavalry, ranged, flying, siege,
  // legendary) among your units in play.
  strategy: {
    onPlay(ctx, _me, p) {
      const types = new Set(creaturesInPlay(ctx.s, p).flatMap((c) => subtypesOf(ctx.s, c)));
      drawFromEffect(ctx, p, types.size);
    },
  },

  // At the end of combat, if the enemy creature it's attached to damaged you, it becomes yours
  // (to your discard pile) and this card is exiled.
  charm: {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      const p = ownerOf(ctx.s, me);
      if (host === null || ownerOf(ctx.s, host) === p) return;
      if (!ctx.s.combat!.cardState[host]?.dealtDamage) return;
      removeFromBattlefield(ctx, me, 'effect', 'exile');
      removeFromBattlefield(ctx, host, 'effect', 'discard', p);
    },
  },

  // Swarm: whenever you play a card with cost 4 or less (while this is in play), draw a card.
  swarm: {
    onCardPlayed(ctx, me, played, by) {
      if (by === ownerOf(ctx.s, me) && (defOf(ctx.s, played).cost ?? 99) <= 4) {
        drawFromEffect(ctx, by, 1);
      }
    },
  },

  barrage: {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: unitsFor(ctx.s, me).filter((c) => (defOf(ctx.s, c).cost ?? 99) <= 4),
        min: 0,
        max: 2,
        then: 'discard',
      });
    },
    handlers: { discard: discardTargets },
  },

  // Attacking non-siege units don't deal damage (lane or Archer) to Castle's owner.
  castle: {
    preventsDamageFrom: (s, me, attacker) =>
      ownerOf(s, attacker) !== ownerOf(s, me) && !subtypesOf(s, attacker).includes('siege'),
  },

  // Damages the owner's opponent (fixes A4: the legacy version hit the defender).
  flanking: {
    onCombatEnd(ctx, me) {
      const p = ownerOf(ctx.s, me);
      dealDamage(ctx, p, opponentOf(p), creaturesInPlay(ctx.s, p).length, me);
    },
  },

  // At the end of combat, if still attached: exile that creature and gain The Messiah. (On The
  // Messiah itself, the game was already won just after combat resolved: see The Messiah.)
  'the-message': {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      const p = ownerOf(ctx.s, me);
      if (host === null || ownerOf(ctx.s, host) !== p) return;
      removeFromBattlefield(ctx, host, 'effect', 'exile');
      gainCard(ctx, p, 'the-messiah', 'discard');
    },
  },

  valor: {
    statMod: (s, me, c) => (ownerOf(s, c) === ownerOf(s, me) ? { power: 3, defense: 2 } : null),
  },

  // Choose two: draw two cards; gain 3 life; Legendary creatures have -2/-2; your creatures
  // have +2/+1. The last two last while Wisdom is in play (fixes A6: only Legendary are hit).
  wisdom: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: ['draw', 'life', 'legendary', 'buff'],
        min: 2,
        max: 2,
        then: 'apply',
      });
    },
    handlers: {
      apply(ctx, data, choice) {
        const me = self(data);
        const p = who(data);
        combatCardState(ctx, me).choices = [...choice.options];
        if (choice.options.includes('draw')) drawFromEffect(ctx, p, 2);
        if (choice.options.includes('life')) gainLife(ctx, p, 3, me);
      },
    },
    statMod(s, me, c) {
      const choices = s.combat?.cardState[me]?.choices ?? [];
      let power = 0;
      let defense = 0;
      if (choices.includes('legendary') && subtypesOf(s, c).includes('legendary')) {
        power -= 2;
        defense -= 2;
      }
      if (choices.includes('buff') && ownerOf(s, c) === ownerOf(s, me)) {
        power += 2;
        defense += 1;
      }
      return power || defense ? { power, defense } : null;
    },
  },
};
