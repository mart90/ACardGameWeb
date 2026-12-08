import { removeFromBattlefield } from '../combat';
import {
  defenseOf,
  isDamagePrevented,
  isOnBattlefield,
  powerOf,
  subtypesOf,
} from '../combat-rules';
import {
  addTempStats,
  combatCardState,
  creaturesInPlay,
  dealDamage,
  discardFromHand,
  drawFromEffect,
  gainLife,
  loseLife,
  moveCard,
  ownerOf,
  supportsInPlay,
} from '../effects';
import { endGame } from '../ops';
import { currencyValueOf, defOf, instance, player } from '../queries';
import { opponentOf } from '../types';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

/** "Its owner discards it": a creature or support leaves the battlefield to its owner's discard. */
const discardFromBattlefield: NonNullable<Ability['handlers']>[string] = (ctx, _data, choice) => {
  for (const t of choice.cards) {
    if (isOnBattlefield(ctx.s, t)) removeFromBattlefield(ctx, t, 'effect', 'discard');
  }
};

export const CREATURES: Record<string, Ability> = {
  // Just after combat resolves, if this dealt damage, its owner draws a card.
  thief: {
    afterResolution(ctx, me) {
      if (ctx.s.combat?.cardState[me]?.dealtDamage) drawFromEffect(ctx, ownerOf(ctx.s, me), 1);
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

  // When played, you may discard a currency card from your hand: this gets +X power, where X is
  // that card's currency value (what it would add if played now: Cobalt varies).
  crow: {
    onPlay(ctx, me, p) {
      const currency = player(ctx.s, p).hand.filter((c) => defOf(ctx.s, c).type === 'currency');
      if (currency.length === 0) return;
      chooseCards(ctx, { self: me, player: p, cards: currency, min: 0, max: 1, then: 'discard' });
    },
    handlers: {
      discard(ctx, data, choice) {
        const me = self(data);
        const p = who(data);
        for (const c of choice.cards) {
          const value = currencyValueOf(ctx.s, c, p);
          discardFromHand(ctx, p, c);
          if (value > 0) addTempStats(ctx, me, value, 0, me);
        }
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

  // +2/+2 when fighting cavalry (once, however many cavalry it fights).
  pikeman: {
    laneMod: (s, _me, opponent) =>
      subtypesOf(s, opponent).includes('cavalry') ? { power: 2, defense: 2 } : null,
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
        ? { power: 1, defense: 1 }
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

  // Damage from an attacking unit, so Castle prevents it (as it does Archer's).
  crossbowman: {
    onPlay(ctx, me, p) {
      if (ctx.s.combat?.attacker === p && !isDamagePrevented(ctx.s, me)) {
        dealDamage(ctx, p, opponentOf(p), 2, me);
      }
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

  // When it blocks a unit (its lane resolves as blocked), gain life equal to the blocked
  // unit's power in that lane.
  'tree-of-life': {
    onCombatEnd(ctx, me) {
      const power = ctx.s.combat?.cardState[me]?.blockedPower;
      if (power !== undefined) gainLife(ctx, ownerOf(ctx.s, me), power, me);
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

  // Just after combat resolves, if The Message is attached to this, its owner wins. Combat damage
  // comes first, so a player it kills has already lost.
  'the-messiah': {
    afterResolution(ctx, me) {
      const attached = ctx.s.combat?.attachments[me] ?? [];
      if (attached.some((a) => instance(ctx.s, a).defId === 'the-message')) {
        endGame(ctx, ownerOf(ctx.s, me), 'alternateWin');
      }
    },
  },

  dragon: {
    onPlay: (ctx, _me, p) => void drawFromEffect(ctx, p, 1),
    onDiscard: (ctx, me, owner) => loseLife(ctx, owner, 3, me),
  },
};
