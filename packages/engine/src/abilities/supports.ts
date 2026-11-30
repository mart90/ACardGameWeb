import { addAttackingToken, removeFromBattlefield } from '../combat';
import { powerOf, subtypesOf } from '../combat-rules';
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
import { createInstance, emit, endGame } from '../ops';
import { defOf, instance } from '../queries';
import { opponentOf } from '../types';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

const discardTargets: NonNullable<Ability['handlers']>[string] = (ctx, _data, choice) => {
  for (const t of choice.cards) removeFromBattlefield(ctx, t, 'effect', 'discard');
};

export const SUPPORTS: Record<string, Ability> = {
  // Rage, Inspiration, Wings and Engineering are pure data (see the card library).

  lifelink: {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      if (host !== null) gainLife(ctx, ownerOf(ctx.s, me), powerOf(ctx.s, host), me);
    },
  },

  blacksmith: {
    statMod: (s, me, c) => (ownerOf(s, c) === ownerOf(s, me) ? { power: 1 } : null),
  },

  rout: {
    canPlay: (s) => (creaturesInPlay(s).length > 0 ? null : 'There are no creatures in play'),
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: creaturesInPlay(ctx.s),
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

  vigilance: {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      if (host !== null) removeFromBattlefield(ctx, host, 'effect', 'hand');
    },
  },

  // This becomes a copy of target friendly attacking creature for the rest of combat: a token
  // that copies the creature's temporary stat changes and stops existing when combat ends.
  copy: {
    canPlay(s, _me, p) {
      if (s.combat?.attacker !== p) return 'Only the attacker can play this';
      return s.combat.attackers.some((a) => ownerOf(s, a) === p)
        ? null
        : 'You have no attacking creature';
    },
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: ctx.s.combat!.attackers.filter((a) => ownerOf(ctx.s, a) === p),
        min: 1,
        max: 1,
        then: 'copy',
      });
    },
    handlers: {
      copy(ctx, data, choice) {
        const p = who(data);
        for (const target of choice.cards) {
          const token = createInstance(ctx, instance(ctx.s, target).defId, p);
          instance(ctx.s, token).token = true;
          emit(ctx, {
            type: 'cardGained',
            player: p,
            iid: token,
            defId: instance(ctx.s, token).defId,
            to: 'battlefield',
          });
          const temp = ctx.s.combat!.cardState[target];
          if (temp?.power || temp?.defense) {
            combatCardState(ctx, token).power = temp.power ?? 0;
            combatCardState(ctx, token).defense = temp.defense ?? 0;
          }
          addAttackingToken(ctx, p, token);
        }
      },
    },
  },

  volley: {
    statMod: (s, me, c) => (ownerOf(s, c) !== ownerOf(s, me) ? { defense: -1 } : null),
  },

  snipe: {
    canPlay: (s) => (creaturesInPlay(s).length > 0 ? null : 'There are no creatures in play'),
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: creaturesInPlay(ctx.s),
        min: 1,
        max: 1,
        then: 'discard',
      });
    },
    handlers: { discard: discardTargets },
  },

  leadership: {
    onPlay: (ctx, _me, p) => void drawFromEffect(ctx, p, creaturesInPlay(ctx.s, p).length),
  },

  // At the end of combat, if the enemy creature it's attached to damaged you, it becomes yours
  // (to your discard pile) and this card is exiled.
  wololo: {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      const p = ownerOf(ctx.s, me);
      if (host === null || ownerOf(ctx.s, host) === p) return;
      if (!ctx.s.combat!.cardState[host]?.dealtDamage) return;
      removeFromBattlefield(ctx, me, 'effect', 'exile');
      removeFromBattlefield(ctx, host, 'effect', 'discard', p);
    },
  },

  // When you play a card costing 4 or less during this combat, draw a card.
  overwhelm: {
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
        cards: creaturesInPlay(ctx.s).filter((c) => (defOf(ctx.s, c).cost ?? 99) <= 4),
        min: 0,
        max: 2,
        then: 'discard',
      });
    },
    handlers: { discard: discardTargets },
  },

  // Prevents all lane damage (and Archer damage) from attacking non-siege creatures.
  castle: {
    preventsDamageFrom: (s, _me, attacker) => !subtypesOf(s, attacker).includes('siege'),
  },

  // Damages the owner's opponent (fixes A4: the legacy version hit the defender).
  flanking: {
    onCombatEnd(ctx, me) {
      const p = ownerOf(ctx.s, me);
      dealDamage(ctx, p, opponentOf(p), creaturesInPlay(ctx.s, p).length, me);
    },
  },

  // At the end of combat, if still attached: exile that creature and gain Sauron. If it's on
  // Sauron, you win (fixes A18: in the legacy engine the Ring exiled Sauron first).
  'ring-of-power': {
    onCombatEnd(ctx, me) {
      const host = hostOf(ctx.s, me);
      const p = ownerOf(ctx.s, me);
      if (host === null || ownerOf(ctx.s, host) !== p) return;
      if (instance(ctx.s, host).defId === 'sauron') {
        endGame(ctx, p, 'alternateWin');
        return;
      }
      removeFromBattlefield(ctx, host, 'effect', 'exile');
      gainCard(ctx, p, 'sauron', 'discard');
    },
  },

  valor: {
    statMod: (s, me, c) => (ownerOf(s, c) === ownerOf(s, me) ? { power: 3, defense: 3 } : null),
  },

  // Choose two: draw two cards; gain 3 life; Legendary creatures have -4/-4; your creatures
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
        power -= 4;
        defense -= 4;
      }
      if (choices.includes('buff') && ownerOf(s, c) === ownerOf(s, me)) {
        power += 2;
        defense += 1;
      }
      return power || defense ? { power, defense } : null;
    },
  },
};
