import { removeFromBattlefield } from '../combat';
import { defenseOf, isDamagePrevented, powerOf, subtypesOf } from '../combat-rules';
import {
  addTempStats,
  combatCardState,
  creaturesInPlay,
  dealDamage,
  discardFromHand,
  drawFromEffect,
  gainLife,
  moveCard,
  ownerOf,
  supportsInPlay,
} from '../effects';
import { nextInt } from '../rng';
import { defOf, player } from '../queries';
import { opponentOf } from '../types';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

/** "Its owner discards it": a creature or support leaves the battlefield to its owner's discard. */
const discardFromBattlefield: NonNullable<Ability['handlers']>[string] = (ctx, _data, choice) => {
  for (const t of choice.cards) removeFromBattlefield(ctx, t, 'effect', 'discard');
};

export const CREATURES: Record<string, Ability> = {
  // At the end of combat, if this dealt damage, the opponent discards a card at random.
  thief: {
    onCombatEnd(ctx, me) {
      if (!ctx.s.combat?.cardState[me]?.dealtDamage) return;
      const victim = opponentOf(ownerOf(ctx.s, me));
      const hand = player(ctx.s, victim).hand;
      if (hand.length === 0) return; // Fixes A7: the legacy version crashed here.
      const [i, rng] = nextInt(ctx.s.rng, hand.length);
      ctx.s.rng = rng;
      discardFromHand(ctx, victim, hand[i]!);
    },
  },

  squire: {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: creaturesInPlay(ctx.s).filter((c) => c !== me),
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

  scout: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: ['ok'],
        min: 1,
        max: 1,
        revealed: [...player(ctx.s, opponentOf(p)).hand],
        then: 'done',
      });
    },
    handlers: { done: () => {} },
  },

  'arrow-runner': {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: creaturesInPlay(ctx.s).filter((c) => subtypesOf(ctx.s, c).includes('ranged')),
        min: 0,
        max: 1,
        then: 'boost',
      });
    },
    handlers: {
      boost(ctx, data, choice) {
        for (const c of choice.cards) addTempStats(ctx, c, 3, 0, self(data));
      },
    },
  },

  // When attacking, at the end of combat, deals damage equal to its power, blocked or not. An
  // unblocked Archer therefore deals damage twice (decided: intended).
  archer: {
    onCombatEnd(ctx, me) {
      const combat = ctx.s.combat!;
      if (!combat.attackers.includes(me) || isDamagePrevented(ctx.s, me)) return;
      const dealt = dealDamage(ctx, combat.attacker, combat.defender, powerOf(ctx.s, me), me);
      if (dealt > 0) combatCardState(ctx, me).dealtDamage = true;
    },
  },

  // +3 defense when fighting cavalry (once, however many cavalry it fights).
  pikeman: {
    laneDefense: (s, _me, opponent) => (subtypesOf(s, opponent).includes('cavalry') ? 3 : 0),
  },

  hero: {
    onPlay(ctx, me, p) {
      const others = creaturesInPlay(ctx.s, p).filter((c) => c !== me).length;
      if (others > 0) addTempStats(ctx, me, others, others, me);
    },
  },

  captain: {
    statMod: (s, me, c) =>
      ownerOf(s, c) === ownerOf(s, me) && subtypesOf(s, c).includes('infantry')
        ? { power: 2, defense: 2 }
        : null,
  },

  scorpion: {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: creaturesInPlay(ctx.s).filter((c) => c !== me && defenseOf(ctx.s, c) <= 2),
        min: 0,
        max: 1,
        then: 'discard',
      });
    },
    handlers: { discard: discardFromBattlefield },
  },

  // Look at the opponent's hand, then you may return this to your hand.
  falcon: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: ['yes', 'no'],
        min: 1,
        max: 1,
        revealed: [...player(ctx.s, opponentOf(p)).hand],
        then: 'return',
      });
    },
    handlers: {
      return(ctx, data, choice) {
        if (
          choice.options[0] === 'yes' &&
          player(ctx.s, who(data)).battlefield.includes(self(data))
        ) {
          removeFromBattlefield(ctx, self(data), 'effect', 'hand');
        }
      },
    },
  },

  crossbowman: {
    onPlay(ctx, me, p) {
      if (ctx.s.combat?.attacker === p) dealDamage(ctx, p, opponentOf(p), 2, me);
    },
  },

  paladin: {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: creaturesInPlay(ctx.s).filter((c) => c !== me),
        min: 0,
        max: 1,
        then: 'weaken',
      });
    },
    handlers: {
      weaken(ctx, data, choice) {
        for (const c of choice.cards) addTempStats(ctx, c, 0, -2, self(data));
      },
    },
  },

  'great-eagle': {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: supportsInPlay(ctx.s),
        min: 0,
        max: 1,
        then: 'discard',
      });
    },
    handlers: { discard: discardFromBattlefield },
  },

  // +2/+2 for each legendary unit you have in play (computed live).
  storyteller: {
    statMod(s, me, c) {
      if (c !== me) return null;
      const n = creaturesInPlay(s, ownerOf(s, me)).filter((x) =>
        subtypesOf(s, x).includes('legendary'),
      ).length;
      return n > 0 ? { power: 2 * n, defense: 2 * n } : null;
    },
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: player(ctx.s, p).discard.filter(
          (c) =>
            defOf(ctx.s, c).type === 'creature' && defOf(ctx.s, c).subtypes.includes('legendary'),
        ),
        min: 0,
        max: 1,
        then: 'recover',
      });
    },
    handlers: {
      recover(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) {
          moveCard(ctx, c, { zone: 'discard', player: p }, { zone: 'hand', player: p });
        }
      },
    },
  },

  // When it blocks, gain life equal to the blocked unit's power at that moment.
  'tree-of-life': {
    onPlay(ctx, me, p) {
      const combat = ctx.s.combat;
      if (combat?.defender !== p) return;
      const blocked = combat.attackers.find((a) => combat.blockers[a]!.includes(me));
      if (blocked !== undefined) gainLife(ctx, p, powerOf(ctx.s, blocked), me);
    },
  },

  // +1/+1 for each other cavalry you have in play (computed live; fixes A9).
  pegasus: {
    statMod(s, me, c) {
      if (c !== me) return null;
      const n = creaturesInPlay(s, ownerOf(s, me)).filter(
        (x) => x !== me && subtypesOf(s, x).includes('cavalry'),
      ).length;
      return n > 0 ? { power: n, defense: n } : null;
    },
  },

  dragon: {
    onPlay: (ctx, _me, p) => void drawFromEffect(ctx, p, 1),
  },
};
