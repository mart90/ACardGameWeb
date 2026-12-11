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
import { defOf, instance, player } from '../queries';
import type { GameState } from '../state';
import type { InstanceId } from '../types';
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
  // Whenever you gain life, look at the top card of your deck (shown to you until you click OK);
  // a currency card is then revealed and put into your hand. With an empty deck nothing happens
  // (no reshuffle: you only look).
  socrates: {
    onLifeGained(ctx, me, p) {
      if (p !== ownerOf(ctx.s, me)) return;
      const top = player(ctx.s, p).deck[0];
      if (top === undefined) return;
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: ['ok'],
        min: 1,
        max: 1,
        revealed: [top],
        then: 'look',
        data: { card: top },
      });
    },
    handlers: {
      look(ctx, data) {
        const p = who(data);
        const top = data.card as InstanceId;
        if (player(ctx.s, p).deck[0] !== top) return;
        const revealed = defOf(ctx.s, top).type === 'currency';
        const defId = instance(ctx.s, top).defId;
        emit(ctx, { type: 'topCardLooked', player: p, iid: top, defId, revealed });
        if (revealed) moveCard(ctx, top, { zone: 'deck', player: p }, { zone: 'hand', player: p });
      },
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

  'joan-of-arc': {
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

  machiavelli: { endTurnDrawBonus: 1 },

  shakespeare: { effectDrawBonus: 1 },

  subutai: {
    statMod: (s, me, c) =>
      sameOwner(s, me, c) && subtypesOf(s, c).includes('cavalry') ? { power: 1, defense: 1 } : null,
  },

  // Your attacking creatures have +2 power.
  napoleon: {
    statMod: (s, me, c) =>
      sameOwner(s, me, c) && s.combat?.attacker === ownerOf(s, me) ? { power: 2 } : null,
  },

  // Cards in your shop cost 1 less (computed; fixes A5).
  'henry-george': { shopCostMod: -1 },

  victoria: {
    onCardBought(ctx, me, bought, by) {
      if (by === ownerOf(ctx.s, me)) boughtToHand(ctx, bought);
    },
  },

  // At the end of your turn: gain 4 life if you did not attack, otherwise lose 2 life.
  gandhi: {
    atEndOfTurn(ctx, me, p) {
      if (player(ctx.s, p).attackedThisTurn) loseLife(ctx, p, 2, me);
      else gainLife(ctx, p, 4, me);
    },
  },

  // Just before combat resolves: any non-siege unit in play, either side's.
  beethoven: {
    beforeResolution(ctx, me) {
      chooseCards(ctx, {
        self: me,
        player: ownerOf(ctx.s, me),
        cards: creaturesInPlay(ctx.s).filter((c) => !subtypesOf(ctx.s, c).includes('siege')),
        min: 0,
        max: 1,
        then: 'devote',
      });
    },
    handlers: {
      devote(ctx, data, choice) {
        for (const c of choice.cards) {
          combatCardState(ctx, c).devotion = true;
          emit(ctx, {
            type: 'creatureModified',
            iid: c,
            power: 0,
            defense: 0,
            devotion: true,
            source: self(data),
          });
        }
      },
    },
  },

  einstein: {
    onCardPlayed(ctx, me, played, by) {
      if (by === ownerOf(ctx.s, me) && defOf(ctx.s, played).type === 'action') {
        drawFromEffect(ctx, by, 1);
      }
    },
  },

  'the-ancient': { worship: { cost: 5, countersToWin: 10 } },
};
