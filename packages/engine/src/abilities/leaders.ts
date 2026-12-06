import { hasKeyword, subtypesOf } from '../combat-rules';
import {
  addTempStats,
  combatCardState,
  creaturesInPlay,
  drawFromEffect,
  gainLife,
  loseLife,
  moveCard,
  ownerOf,
} from '../effects';
import { emit } from '../ops';
import { defOf, instance, isFinished, player } from '../queries';
import type { GameState } from '../state';
import type { InstanceId } from '../types';
import { getAbility } from './registry';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

const sameOwner = (s: GameState, a: InstanceId, b: InstanceId) =>
  instance(s, a).owner === instance(s, b).owner;

/** Bought card → owner's hand (Adam Smith, Victoria), if it is still in their discard pile. */
function boughtToHand(ctx: Parameters<NonNullable<Ability['onPlay']>>[0], card: InstanceId): void {
  const p = ownerOf(ctx.s, card);
  if (player(ctx.s, p).discard.includes(card)) {
    moveCard(ctx, card, { zone: 'discard', player: p }, { zone: 'hand', player: p });
  }
}

export const LEADERS: Record<string, Ability> = {
  'marcus-aurelius': {
    onTurnStart(ctx, me, p) {
      if (p === ownerOf(ctx.s, me)) player(ctx.s, p).freeRefreshes++;
    },
  },

  cleopatra: {
    onTurnStart(ctx, me, p) {
      if (p === ownerOf(ctx.s, me)) gainLife(ctx, p, 1, me);
    },
  },

  // Each combat (either player's), just before it resolves, you may give a creature +1/+1.
  'julius-caesar': {
    beforeResolution(ctx, me) {
      chooseCards(ctx, {
        self: me,
        player: ownerOf(ctx.s, me),
        cards: creaturesInPlay(ctx.s),
        min: 0,
        max: 1,
        then: 'boost',
      });
    },
    handlers: {
      boost(ctx, data, choice) {
        for (const c of choice.cards) addTempStats(ctx, c, 1, 1, self(data));
      },
    },
  },

  alexander: {
    onCardPlayed(ctx, me, played, by) {
      if (by === ownerOf(ctx.s, me) && defOf(ctx.s, played).type === 'support') {
        drawFromEffect(ctx, by, 1);
      }
    },
  },

  'attila-the-hun': { damageBonus: 1 },

  'thomas-aquinas': {
    onCardBought(ctx, me, _bought, by) {
      if (by === ownerOf(ctx.s, me)) gainLife(ctx, by, 2, me);
    },
  },

  // When attacking, the second creature you play can't be blocked (unless it has taunt).
  charlemagne: {
    onCardPlayed(ctx, me, played, by) {
      const combat = ctx.s.combat;
      if (
        !combat ||
        by !== ownerOf(ctx.s, me) ||
        combat.attacker !== by ||
        defOf(ctx.s, played).type !== 'creature' ||
        combat.attackerCreaturesPlayed !== 2 ||
        !combat.attackers.includes(played) ||
        hasKeyword(ctx.s, played, 'taunt')
      ) {
        return;
      }
      combatCardState(ctx, played).unblockable = true;
      emit(ctx, {
        type: 'creatureModified',
        iid: played,
        power: 0,
        defense: 0,
        unblockable: true,
        source: me,
      });
    },
  },

  gandhi: {
    onCombatStart(ctx, me) {
      const p = ownerOf(ctx.s, me);
      if (ctx.s.combat?.defender !== p) return;
      gainLife(ctx, p, 2, me);
      drawFromEffect(ctx, p, 1);
    },
  },

  'adam-smith': {
    onCardBought(ctx, me, bought, by) {
      if (by === ownerOf(ctx.s, me) && defOf(ctx.s, bought).type === 'currency') {
        boughtToHand(ctx, bought);
      }
    },
  },

  moses: { endTurnDrawBonus: 1 },

  socrates: { effectDrawBonus: 1 },

  'genghis-khan': {
    statMod: (s, me, c) =>
      sameOwner(s, me, c) && subtypesOf(s, c).includes('cavalry') ? { power: 1, defense: 1 } : null,
  },

  napoleon: {
    statMod: (s, me, c) => (sameOwner(s, me, c) ? { power: 2 } : null),
  },

  // When you play an action costing 4 or less, you may pay 1 life to resolve it again (with its
  // own fresh choices: Trade discards another card).
  'albert-einstein': {
    onCardPlayed(ctx, me, played, by) {
      const def = defOf(ctx.s, played);
      if (by !== ownerOf(ctx.s, me) || def.type !== 'action' || (def.cost ?? 99) > 4) return;
      chooseOptions(ctx, {
        self: me,
        player: by,
        options: ['yes', 'no'],
        min: 1,
        max: 1,
        then: 'again',
        data: { action: played },
      });
    },
    handlers: {
      again(ctx, data, choice) {
        if (choice.options[0] !== 'yes') return;
        const p = who(data);
        const action = data.action as InstanceId;
        loseLife(ctx, p, 1, self(data));
        if (isFinished(ctx.s)) return;
        getAbility(instance(ctx.s, action).defId)?.onPlay?.(ctx, action, p);
      },
    },
  },

  victoria: {
    onCardBought(ctx, me, bought, by) {
      if (by === ownerOf(ctx.s, me)) boughtToHand(ctx, bought);
    },
  },

  // Your defending creatures have +5 power (fixes A2: the legacy version never applied).
  'joan-of-arc': {
    statMod: (s, me, c) =>
      sameOwner(s, me, c) && s.combat?.defender === ownerOf(s, me) ? { power: 5 } : null,
  },

  elizabeth: {
    onCardPlayed(ctx, me, played, by) {
      if (by === ownerOf(ctx.s, me) && defOf(ctx.s, played).type === 'action') {
        drawFromEffect(ctx, by, 1);
      }
    },
  },

  // Cards in your shop cost 2 less (computed; fixes A5).
  'henry-george': { shopCostMod: -2 },

  'the-ancient': { worship: { cost: 5, countersToWin: 10 } },
};
