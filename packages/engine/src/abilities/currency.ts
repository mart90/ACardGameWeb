import { loseLife } from '../effects';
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

  diamond: {
    onPlay: (ctx, self, p) => loseLife(ctx, p, 1, self),
  },
};
