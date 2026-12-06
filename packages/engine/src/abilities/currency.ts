import { loseLife, moveCard } from '../effects';
import { player } from '../queries';
import { opponentOf } from '../types';
import type { Ability } from './types';

export const CURRENCY: Record<string, Ability> = {
  // Worth the opponent's shop level minus yours, plus one (0 if you are ahead).
  cobalt: {
    value(s, _self, p) {
      const mine = player(s, p).shopLevel;
      const theirs = player(s, opponentOf(p)).shopLevel;
      return theirs >= mine ? theirs - mine + 1 : 0;
    },
  },

  // Worth the highest-value currency played this turn. When bought, the currency used to buy it
  // is exiled: the most recently played currency cards, until they cover the price.
  'black-market': {
    // Only your own plays this turn count; off-turn there are none.
    value: (s, _self, p) =>
      s.turnPlayer === p ? Math.max(0, ...s.turn.currencyPlayed.map((c) => c.value)) : 0,
    onBuy(ctx, _self, p, paid) {
      let covered = 0;
      for (const { iid, value } of [...ctx.s.turn.currencyPlayed].reverse()) {
        if (covered >= paid) break;
        if (!player(ctx.s, p).played.includes(iid)) continue;
        moveCard(ctx, iid, { zone: 'played', player: p }, { zone: 'exile' });
        covered += value;
      }
    },
  },

  diamond: {
    onPlay: (ctx, self, p) => loseLife(ctx, p, 1, self),
  },
};
