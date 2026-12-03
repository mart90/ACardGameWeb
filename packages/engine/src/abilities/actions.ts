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
import { drawCards, emit, replaceShop, shuffleInPlace } from '../ops';
import { defOf, effectiveShopLevel, instance, player } from '../queries';
import type { GameState, TurnEffect } from '../state';
import type { InstanceId, PlayerId, Tier } from '../types';
import { opponentOf, TIERS } from '../types';
import { chooseCards, chooseOptions, self, who } from './helpers';
import type { Ability } from './types';

/** Other cards in hand (the action itself is still in hand when `canPlay` is checked). */
const otherHandCards = (s: GameState, me: InstanceId, p: PlayerId) =>
  player(s, p).hand.filter((c) => c !== me);

const needOtherCards =
  (n: number, reason: string) =>
  (s: GameState, me: InstanceId, p: PlayerId): string | null =>
    otherHandCards(s, me, p).length >= n ? null : reason;

function addTurnEffect(ctx: Ctx, p: PlayerId, effect: TurnEffect, source: InstanceId): void {
  ctx.s.turn.effects.push(effect);
  emit(ctx, { type: 'turnEffect', player: p, effect, source });
}

/** Exile this card from "played this turn" (Breakthrough). */
function exileSelfFromPlayed(ctx: Ctx, me: InstanceId, p: PlayerId): void {
  if (player(ctx.s, p).played.includes(me)) {
    moveCard(ctx, me, { zone: 'played', player: p }, { zone: 'exile' });
  }
}

export const ACTIONS: Record<string, Ability> = {
  // Discard a card. If it was currency, draw two cards. Otherwise, gain a Silver.
  trade: {
    canPlay: needOtherCards(1, 'You need another card in hand to discard'),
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

  // Look at the top five cards of any shop pile and put any of them on the bottom. Then you may
  // refresh your shop for free, from any pile at or below your shop level, as a normal refresh.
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
        if (pile.length < 5 && ctx.s.shopDiscards[tier].length > 0) {
          pile.push(...ctx.s.shopDiscards[tier].splice(0));
          shuffleInPlace(ctx, pile);
          emit(ctx, { type: 'shopPileReshuffled', tier, count: pile.length });
        }
        chooseCards(ctx, {
          self: self(data),
          player: who(data),
          cards: pile.slice(0, 5),
          min: 0,
          max: 5,
          then: 'bottom',
          data: { tier },
        });
      },
      bottom(ctx, data, choice) {
        const tier = data.tier as Tier;
        const pile = ctx.s.shopPiles[tier];
        for (const c of choice.cards) {
          pile.splice(pile.indexOf(c), 1);
          pile.push(c);
        }
        const level = effectiveShopLevel(ctx.s, who(data));
        chooseOptions(ctx, {
          self: self(data),
          player: who(data),
          options: ['no', ...TIERS.filter((t) => t <= level).map(String)],
          min: 1,
          max: 1,
          then: 'refresh',
        });
      },
      refresh(ctx, data, choice) {
        const option = choice.options[0]!;
        if (option !== 'no') replaceShop(ctx, who(data), Number(option) as Tier, 'effect');
      },
    },
  },

  well: { onPlay: (ctx, me, p) => gainLife(ctx, p, 2, me) },

  recall: {
    canPlay: (s, _me, p) => (player(s, p).discard.length > 0 ? null : 'Your discard pile is empty'),
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: [...player(ctx.s, p).discard],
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
      dealDamage(ctx, p, opponentOf(p), 2, me);
      loseLife(ctx, p, 4, me);
    },
  },

  merchant: {
    onPlay: (ctx, me, p) => addTurnEffect(ctx, p, { kind: 'shopDiscount', amount: 1 }, me),
  },

  // Look at the opponent's hand. You may choose a non-currency card; they discard it.
  spy: {
    onPlay(ctx, me, p) {
      const hand = player(ctx.s, opponentOf(p)).hand;
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: hand.filter((c) => defOf(ctx.s, c).type !== 'currency'),
        revealed: [...hand],
        min: 0,
        max: 1,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        for (const c of choice.cards) discardFromHand(ctx, opponentOf(who(data)), c);
      },
    },
  },

  reason: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: ['silver', 'draw'],
        min: 1,
        max: 1,
        then: 'apply',
      });
    },
    handlers: {
      apply(ctx, data, choice) {
        if (choice.options[0] === 'silver') gainCard(ctx, who(data), 'silver');
        else drawFromEffect(ctx, who(data), 2);
      },
    },
  },

  // Choose a cost: your shop is that level for the rest of this turn. Exile this.
  breakthrough: {
    onPlay(ctx, me, p) {
      chooseOptions(ctx, {
        self: me,
        player: p,
        options: TIERS.map(String),
        min: 1,
        max: 1,
        then: 'apply',
      });
    },
    handlers: {
      apply(ctx, data, choice) {
        const level = Number(choice.options[0]) as Tier;
        addTurnEffect(ctx, who(data), { kind: 'shopLevel', level }, self(data));
        exileSelfFromPlayed(ctx, self(data), who(data));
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

  reform: {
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
        for (const c of choice.cards) exileFromHand(ctx, who(data), c);
        drawFromEffect(ctx, who(data), 3);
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
        cards: player(ctx.s, p).hand.filter((c) => defOf(ctx.s, c).type !== 'currency'),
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

  // Exile at least two cards from your hand. Gain a Gold.
  chapel: {
    canPlay: needOtherCards(2, 'You need two other cards in hand to exile'),
    onPlay(ctx, me, p) {
      const hand = [...player(ctx.s, p).hand];
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: hand,
        min: 2,
        max: hand.length,
        then: 'exile',
      });
    },
    handlers: {
      exile(ctx, data, choice) {
        for (const c of choice.cards) exileFromHand(ctx, who(data), c);
        gainCard(ctx, who(data), 'gold');
      },
    },
  },

  university: {
    onPlay(ctx, me, p) {
      gainLife(ctx, p, 2, me);
      drawFromEffect(ctx, p, 2);
    },
  },

  redeploy: {
    onPlay(ctx, me, p) {
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: player(ctx.s, p).discard.filter(
          (c) =>
            defOf(ctx.s, c).type === 'creature' && !defOf(ctx.s, c).subtypes.includes('legendary'),
        ),
        min: 0,
        max: 2,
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

  // Look at the top card of your deck. You may discard it. Then, draw three cards.
  library: {
    onPlay(ctx, me, p) {
      const ps = player(ctx.s, p);
      if (ps.deck.length === 0 && ps.discard.length > 0) {
        const count = ps.discard.length;
        ps.deck = ps.discard;
        ps.discard = [];
        shuffleInPlace(ctx, ps.deck);
        emit(ctx, { type: 'deckReshuffled', player: p, count });
      }
      chooseCards(ctx, {
        self: me,
        player: p,
        cards: ps.deck.slice(0, 1),
        min: 0,
        max: 1,
        then: 'discard',
      });
    },
    handlers: {
      discard(ctx, data, choice) {
        const p = who(data);
        for (const c of choice.cards)
          moveCard(ctx, c, { zone: 'deck', player: p }, { zone: 'discard', player: p });
        drawFromEffect(ctx, p, 3);
      },
    },
  },

  // Exile a card from your hand. Then, gain 1 life for each card in your hand.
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
        for (const c of choice.cards) exileFromHand(ctx, p, c);
        gainLife(ctx, p, player(ctx.s, p).hand.length, self(data));
      },
    },
  },

  artillery: {
    onPlay: (ctx, me, p) => void dealDamage(ctx, p, opponentOf(p), 5, me),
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
