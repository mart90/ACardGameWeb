import { removeFromBattlefield } from '../combat';
import {
  fightingUnits,
  friendlySupportsAffecting,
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
import { emit, endGame } from '../ops';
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

  // +1/+1 for each of its owner's supports affecting it: attached to it, or in play with an
  // effect that applies to it (Valor, Blacksmith, Monastery, Wisdom's options, its owner's own
  // Wall while attacking). Computed live; an enemy's Rage or Charm doesn't count.
  'eager-recruit': {
    statMod(s, me, c) {
      if (c !== me) return null;
      const n = friendlySupportsAffecting(s, me).length;
      return n > 0 ? { power: n, defense: n } : null;
    },
  },

  // When played, you may discard a currency card from your hand: this gets +X power, where X is
  // that card's currency value (what it would add if played now: Alms varies).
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

  // When combat resolves, if attacking, deals damage equal to its power, blocked or not: after
  // "just before combat resolves" effects, before "just after" ones. An unblocked Archer
  // therefore deals damage twice (decided: intended).
  archer: {
    atResolution(ctx, me) {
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

  springald: {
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

  // Damage from an attacking unit, so Castle prevents it (as it does Archer's).
  crossbowman: {
    onPlay(ctx, me, p) {
      if (ctx.s.combat?.attacker === p && !isDamagePrevented(ctx.s, me)) {
        dealDamage(ctx, p, opponentOf(p), 2, me);
      }
    },
  },

  // Devotion and "units fighting this can't have devotion" are keywords. The next unit its owner
  // plays while this is in play (this combat) gets devotion; only that one.
  monk: {
    onCardPlayed(ctx, me, played, by) {
      if (by !== ownerOf(ctx.s, me) || played === me) return;
      if (defOf(ctx.s, played).type !== 'creature' || !isOnBattlefield(ctx.s, played)) return;
      const st = combatCardState(ctx, me);
      if (st.devotionGiven) return;
      st.devotionGiven = true;
      combatCardState(ctx, played).devotion = true;
      emit(ctx, {
        type: 'creatureModified',
        iid: played,
        power: 0,
        defense: 0,
        devotion: true,
        source: me,
      });
    },
  },

  eagle: {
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

  // When its lane resolves, if it blocks a unit alone (the only blocker, and the lane resolves as
  // blocked), gain life equal to the blocked unit's power in that lane.
  'tree-of-life': {
    atResolution(ctx, me) {
      const power = ctx.s.combat?.cardState[me]?.blockedPower;
      if (power === undefined || fightingUnits(ctx.s, me).length !== 1) return;
      const attacker = fightingUnits(ctx.s, me)[0]!;
      if (ctx.s.combat!.blockers[attacker]?.length !== 1) return;
      gainLife(ctx, ownerOf(ctx.s, me), power, me);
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
  // comes first, so a player it kills has already lost. The Message leaves The Messiah alone, so
  // the order of the two triggers doesn't matter.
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
