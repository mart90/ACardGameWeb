import { DEFAULT_RULES, getCardDef } from '@acg/engine';
import { CARD_TEXT } from './cards';
import { GLOSSARY } from './glossary';

const r = DEFAULT_RULES;
const name = (id: string) => CARD_TEXT[id]?.name ?? id;
const basics = r.basicSupply
  .map((id) => {
    const def = getCardDef(id);
    return `${name(id)} (cost ${def.cost}, worth ${def.value})`;
  })
  .join(' or ');

/**
 * The rules as a player needs them, in Markdown (for the AI player's `rules` tool and, later, a
 * rules page). Numbers come from the engine's rule config, so they can't drift from the game.
 */
export const RULES_TEXT = `# Rules

A two-player deckbuilder about combat. Reduce your opponent's life from ${r.startingLife} to 0, mostly by
attacking. You build your deck during the game by buying cards.

## Setup

- Each player starts with ${r.startingLife} life and ${r.startingHand.map((h) => `${h.count} ${name(h.cardId)}`).join(', ')} in hand. Decks and discard piles start empty.
- Each player has their own shop of ${r.shopSize} cards, dealt from shared face-down piles by cost (2–7).
  Shops start at level ${r.minShopLevel}, dealt from the ${r.minShopLevel}-cost pile.
- The starting player is chosen at random.

## Your turn

Do any of these, as often as you like, in any order:

- **Play a card** from your hand.
- **Buy** a card from your shop for its cost, or a ${basics}
  from the unlimited supply. Bought cards go to your discard pile.
- **Refresh your shop**: its cards go to the shop discard piles, and ${r.shopSize} new ones are dealt from a
  pile you choose, at or below your shop level. The first refresh each turn is free; after that,
  each costs ${r.paidRefresh.currency} currency or ${r.paidRefresh.life} life.
- **Upgrade your shop** one level, for (${r.upgradeCostBase} + current level) currency. Maximum level ${r.maxShopLevel}.
- **Attack**, once per turn, by playing a creature (or a permanent support) to start combat.
- **End your turn**: the cards you played go to your discard pile, then you draw ${r.drawPerTurn} (the
  starting player draws ${r.firstTurnDraw} after the very first turn). Unspent currency is lost.

**Your hand stays between turns**: only played cards are discarded. If you end your turn with
more than ${r.fatigueHandLimit} cards in hand, you lose 1 life per card over ${r.fatigueHandLimit} (fatigue).

**Currency**: playing a currency card adds its value to this turn's currency, which you spend on
buying, upgrading and paid refreshes.

**Drawing**: when your deck is empty, your discard pile is shuffled into a new deck. If both are
empty, you draw nothing.

## Card types

- **Currency** and **Action** cards: play outside combat, on your turn.
- **Leader**: play outside combat; it replaces your current leader (the old one is removed from
  the game). Leaders have lasting effects.
- **Creature**: has power and defense. Playing one on your turn outside combat starts combat.
- **Support**: *instant* (resolves and is gone), *permanent* (stays in play until combat ends;
  can start combat) or *attached* (attaches to a creature and leaves with it).

## Combat

1. The attacker starts combat by playing a creature or a permanent support. The other player is
   the defender. Combat can be started once per turn.
2. Players then take turns: on your turn in combat, play a creature or a support from your hand,
   or **pass**. The defender plays from their hand during the attacker's turn, so cards kept in
   hand are your defense. When both players pass in a row, combat resolves.
   - The attacker's creatures are attacking creatures.
   - Each of the defender's creatures blocks one attacking creature. Several can block the same
     one.
   - Currency, Action and Leader cards can't be played during combat.
3. A creature whose defense drops to 0 is removed at once, with its attached supports.
4. **Resolution**, for each attacking creature, with its blockers' power and defense added up
   (a creature's power is all its modifiers added up, and never less than 0):
   - It is **blocked** if its power is less than the blockers' total defense, **or** its
     defense is at most the blockers' total power.
   - If it isn't blocked, it deals damage equal to its power to the defender.
   - Creatures don't damage each other: blocking only decides whether damage gets through.
5. Afterwards, all of the attacker's combat cards count as played this turn, and the defender's
   go to their discard pile. Combat effects end. The attacker's turn continues, but they can't
   attack again.

When several effects trigger at once, the one that came into play last resolves first.

## Winning

A player at 0 life or less loses. Some cards have other ways to win (${name('eva')}; ${name('sauron')} with
${name('ring-of-power')}).

## Hidden information

Hands, decks and the order of the shop piles are hidden. Discard piles, shops, played cards,
leaders and everything in combat are public. Some cards reveal a player's hand.

## Keywords and terms

${GLOSSARY.map((g) => `- **${g.term}**: ${g.text}`).join('\n')}
`;
