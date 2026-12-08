import {
  dealDamage,
  discardFromHand,
  drawFromEffect,
  exileFromHand,
  gainCard,
  gainLife,
  loseLife,
  moveCard,
} from '../effects';
import type { Ctx } from '../ops';
import { changeCurrency, drawCards, emit, shuffleInPlace } from '../ops';
import { defOf, instance, player } from '../queries';
import type { GameState, TurnEffect } from '../state';
import type { InstanceId, PlayerId, Tier } from '../types';
import { opponentOf, TIERS } from '../types';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

/** Other cards in hand (the action itself is still in hand when `canPlay` is checked). */
const otherHandCards = (s: GameState, me: InstanceId, p: PlayerId) =>
  player(s, p).hand.filter((c) => c !== me);

const nonCurrency = (s: GameState, cards: InstanceId[]) =>
  cards.filter((c) => defOf(s, c).type !== 'currency');

const needOtherCards =
  (n: number, reason: string) =>
  (s: GameState, me: InstanceId, p: PlayerId): string | null =>
    otherHandCards(s, me, p).length >= n ? null : reason;

function addTurnEffect(ctx: Ctx, p: PlayerId, effect: TurnEffect, source: InstanceId): void {
  ctx.s.turn.effects.push(effect);
  emit(ctx, { type: 'turnEffect', player: p, effect, source });
}

export const ACTIONS: Record<string, Ability> = {
  // Discard a card. If you did: draw two cards if it was a currency card, otherwise gain a
  // Silver. With an empty hand it does nothing (it can still be played).
  trade: {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: [...player(ctx.s, p).hand],
        min: 1,
        max: 1,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) {
          discardFromHand(ctx, p, c);
          if (defOf(ctx.s, c).type === 'currency') drawFromEffect(ctx, p, 2);
          else gainCard(ctx, p, 'silver');
        }
      },
    },
  },

  // Look at the top two cards of any shop pile (whatever your shop level). Draw a card.
  market: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: TIERS.map(String),
        min: 1,
        max: 1,
        then: 'look',
      });
    },
    handlers: {
      look(ctx, data, choice) {
        const tier = Number(choice.options[0]) as Tier;
        const pile = ctx.s.shopPiles[tier];
        if (pile.length < 2 && ctx.s.shopDiscards[tier].length > 0) {
          pile.push(...ctx.s.shopDiscards[tier].splice(0));
          shuffleInPlace(ctx, pile);
          emit(ctx, { type: 'shopPileReshuffled', tier, count: pile.length });
        }
        const top = pile.slice(0, 2);
        if (top.length === 0) {
          drawFromEffect(ctx, who(data), 1);
          return;
        }
        chooseOptions(ctx, {
          self: self(data),
          player: who(data),
          options: ['ok'],
          min: 1,
          max: 1,
          revealed: top,
          then: 'draw',
        });
      },
      draw(ctx, data) {
        drawFromEffect(ctx, who(data), 1);
      },
    },
  },

  well: { onPlay: (ctx, me, p) => gainLife(ctx, p, 2, me) },

  recall: {
    canPlay: (s, _me, p) =>
      nonCurrency(s, player(s, p).discard).length > 0
        ? null
        : 'Your discard pile has no non-currency cards',
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: nonCurrency(ctx.s, player(ctx.s, p).discard),
        min: 1,
        max: 1,
        then: 'take',
      });
    },
    handlers: {
      take(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards)
          moveCard(ctx, c, { zone: 'discard', player: p }, { zone: 'hand', player: p });
      },
    },
  },

  sacrifice: {
    onPlay(ctx, me, p) {
      // Life first: at 4 life or less you lose before the damage is dealt.
      loseLife(ctx, p, 4, me);
      dealDamage(ctx, p, opponentOf(p), 2, me);
    },
  },

  merchant: {
    onPlay: (ctx, me, p) => addTurnEffect(ctx, p, { kind: 'shopDiscount', amount: 1 }, me),
  },

  // Look at the opponent's hand. You may choose a non-currency card; they discard it. You lose 1
  // life (whether or not you chose a card).
  spy: {
    onPlay(ctx, me, p) {
      const hand = player(ctx.s, opponentOf(p)).hand;
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: nonCurrency(ctx.s, hand),
        revealed: [...hand],
        min: 0,
        max: 1,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        for (const c of choice.cards) discardFromHand(ctx, opponentOf(who(data)), c);
        loseLife(ctx, who(data), 1, self(data));
      },
    },
  },

  // Choose one: discard a card to draw two cards, or gain a Silver. With an empty hand, only the
  // Silver can be chosen.
  reason: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: player(ctx.s, p).hand.length > 0 ? ['draw', 'silver'] : ['silver'],
        min: 1,
        max: 1,
        then: 'apply',
      });
    },
    handlers: {
      apply(ctx, data, choice) {
        const p = who(data);
        if (choice.options[0] === 'silver') {
          gainCard(ctx, p, 'silver');
          return;
        }
        chooseCards(ctx, {
          self: self(data),
          player: p,
          cards: [...player(ctx.s, p).hand],
          min: 1,
          max: 1,
          then: 'discard',
        });
      },
      discard(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) discardFromHand(ctx, p, c);
        if (choice.cards.length > 0) drawFromEffect(ctx, p, 2);
      },
    },
  },

  // Discard any number of units from your hand. Gain life equal to their total base health.
  inn: {
    onPlay(ctx, me, p) {
      const units = player(ctx.s, p).hand.filter((c) => defOf(ctx.s, c).type === 'creature');
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: units,
        min: 0,
        max: units.length,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        const p = who(data);
        let health = 0;
        for (const c of choice.cards) {
          health += defOf(ctx.s, c).defense ?? 0;
          discardFromHand(ctx, p, c);
        }
        if (health > 0) gainLife(ctx, p, health, self(data));
      },
    },
  },

  // Deal 2 damage. You may discard a cavalry card from your hand to draw two cards.
  raid: {
    onPlay(ctx, me, p) {
      dealDamage(ctx, p, opponentOf(p), 2, me);
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: player(ctx.s, p).hand.filter((c) => defOf(ctx.s, c).subtypes.includes('cavalry')),
        min: 0,
        max: 1,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        for (const c of choice.cards) {
          discardFromHand(ctx, who(data), c);
          drawFromEffect(ctx, who(data), 2);
        }
      },
    },
  },

  // Exile any number of cards from your hand. Gain 1 life and 1 currency for each.
  reform: {
    onPlay(ctx, me, p) {
      const hand = [...player(ctx.s, p).hand];
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: hand,
        min: 0,
        max: hand.length,
        then: 'exile',
      });
    },
    handlers: {
      exile(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) exileFromHand(ctx, p, c);
        gainLife(ctx, p, choice.cards.length, self(data));
        changeCurrency(ctx, p, choice.cards.length);
      },
    },
  },

  // Exile a non-currency card from your hand. Gain a card from your shop.
  upgrade: {
    canPlay: (s, me, p) =>
      otherHandCards(s, me, p).some((c) => defOf(s, c).type !== 'currency')
        ? null
        : 'You need a non-currency card in hand to exile',
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: nonCurrency(ctx.s, player(ctx.s, p).hand),
        min: 1,
        max: 1,
        then: 'exile',
      });
    },
    handlers: {
      exile(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) exileFromHand(ctx, p, c);
        chooseCards(ctx, {
          self: self(data),
          player: p,
          cards: [...player(ctx.s, p).shop],
          min: 1,
          max: 1,
          then: 'gain',
        });
      },
      gain(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) {
          instance(ctx.s, c).owner = p;
          moveCard(ctx, c, { zone: 'shop', player: p }, { zone: 'discard', player: p });
        }
      },
    },
  },

  // Discard your hand. Draw three cards.
  replenish: {
    onPlay(ctx, _me, p) {
      for (const c of [...player(ctx.s, p).hand]) discardFromHand(ctx, p, c);
      drawFromEffect(ctx, p, 3);
    },
  },

  university: {
    onPlay(ctx, me, p) {
      drawFromEffect(ctx, p, 1);
      gainLife(ctx, p, 2, me);
    },
  },

  // Look at the opponent's hand and choose a currency card from it. Then you may discard non-siege
  // units from your hand: if their total base power is 6 or more, the opponent exiles that card;
  // otherwise, they discard it.
  plunder: {
    onPlay(ctx, me, p) {
      const hand = player(ctx.s, opponentOf(p)).hand;
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: hand.filter((c) => defOf(ctx.s, c).type === 'currency'),
        revealed: [...hand],
        min: 1,
        max: 1,
        then: 'take',
      });
    },
    handlers: {
      take(ctx, data, choice) {
        const target = choice.cards[0];
        if (target === undefined) return;
        const p = who(data);
        const units = player(ctx.s, p).hand.filter((c) => {
          const def = defOf(ctx.s, c);
          return def.type === 'creature' && !def.subtypes.includes('siege');
        });
        chooseCards(ctx, {
          self: self(data),
          player: p,
          cards: units,
          min: 0,
          max: units.length,
          then: 'resolve',
          data: { target },
        });
      },
      resolve(ctx, data, choice) {
        const p = who(data);
        const target = data.target as InstanceId;
        let power = 0;
        for (const c of choice.cards) {
          power += defOf(ctx.s, c).power ?? 0;
          discardFromHand(ctx, p, c);
        }
        if (power >= 6) exileFromHand(ctx, opponentOf(p), target);
        else discardFromHand(ctx, opponentOf(p), target);
      },
    },
  },

  // Choose one: return two cards from your discard pile to your hand, or draw two cards.
  library: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: ['return', 'draw'],
        min: 1,
        max: 1,
        then: 'choose',
      });
    },
    handlers: {
      choose(ctx, data, choice) {
        const p = who(data);
        if (choice.options[0] === 'draw') {
          drawFromEffect(ctx, p, 2);
          return;
        }
        chooseCards(ctx, {
          self: self(data),
          player: p,
          cards: [...player(ctx.s, p).discard],
          min: 2,
          max: 2,
          then: 'take',
        });
      },
      take(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards)
          moveCard(ctx, c, { zone: 'discard', player: p }, { zone: 'hand', player: p });
      },
    },
  },

  // Exile a card from your hand. Gain life equal to its printed cost plus 2 (no cost counts as 0).
  alchemy: {
    canPlay: needOtherCards(1, 'You need another card in hand to exile'),
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: [...player(ctx.s, p).hand],
        min: 1,
        max: 1,
        then: 'exile',
      });
    },
    handlers: {
      exile(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards) {
          exileFromHand(ctx, p, c);
          gainLife(ctx, p, (defOf(ctx.s, c).cost ?? 0) + 2, self(data));
        }
      },
    },
  },

  // Discard any number of flying units from your hand. Deal damage equal to their total base power.
  storm: {
    onPlay(ctx, me, p) {
      const flyers = player(ctx.s, p).hand.filter(
        (c) => defOf(ctx.s, c).type === 'creature' && defOf(ctx.s, c).subtypes.includes('flying'),
      );
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: flyers,
        min: 0,
        max: flyers.length,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        const p = who(data);
        let power = 0;
        for (const c of choice.cards) {
          power += defOf(ctx.s, c).power ?? 0;
          discardFromHand(ctx, p, c);
        }
        if (power > 0) dealDamage(ctx, p, opponentOf(p), power, self(data));
      },
    },
  },

  // Draw until you have seven cards in hand, discarding any currency cards drawn.
  'fires-of-industry': {
    onPlay(ctx, _me, p) {
      const ps = player(ctx.s, p);
      // Each card can be drawn at most once, so discarded currency reshuffled back in can't loop.
      let budget = ps.deck.length + ps.discard.length;
      while (ps.hand.length < 7 && budget-- > 0) {
        const [card] = drawCards(ctx, p, 1);
        if (card === undefined) break;
        if (defOf(ctx.s, card).type === 'currency') discardFromHand(ctx, p, card);
      }
    },
  },

  'free-trade': {
    onPlay: (ctx, me, p) => addTurnEffect(ctx, p, { kind: 'freeTrade' }, me),
  },
};
