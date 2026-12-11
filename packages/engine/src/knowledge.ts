import type { GameEvent, ZoneName } from './events';
import type { GameState } from './state';
import type { PlayerId } from './types';

/** Zones both players can see; a card moving from one of these into a hand stays known. */
const PUBLIC_ZONES: readonly ZoneName[] = [
  'discard',
  'played',
  'exile',
  'shop',
  'battlefield',
  'shopDiscard',
];

function forgetOne(known: string[], defId: string): void {
  const i = known.indexOf(defId);
  if (i >= 0) known.splice(i, 1);
}

/**
 * Updates what each player knows about the other's hand from an action's events.
 *
 * Knowledge is a multiset of card ids, never instance ids: if a player knows the opponent holds a
 * Knight and the opponent plays a Knight, one known Knight is forgotten, whether or not it was the
 * same copy. That's all a player at a real table could know (as in MTG Arena).
 */
export function trackKnowledge(s: GameState, events: readonly GameEvent[]): void {
  const known = (p: PlayerId) => s.players[p].knownByOpponent;
  const defIdOf = (iid: number) => s.cards[iid]?.defId;

  for (const e of events) {
    switch (e.type) {
      case 'cardsRevealed':
        // A reveal shows the whole hand (Spy, Scout, Plunder): everything in it becomes known.
        if (e.iids && e.owner !== e.to) {
          s.players[e.owner].knownByOpponent = e.iids
            .map(defIdOf)
            .filter((d): d is string => d !== undefined);
        }
        break;
      case 'cardPlayed':
        forgetOne(known(e.player), e.defId);
        break;
      // A revealed card is about to go to its owner's hand (Socrates).
      case 'topCardLooked':
        if (e.revealed && e.defId) known(e.player).push(e.defId);
        break;
      case 'cardMoved':
        if (e.player === null) break;
        if (e.from === 'hand') forgetOne(known(e.player), e.defId);
        if (e.to === 'hand' && PUBLIC_ZONES.includes(e.from)) known(e.player).push(e.defId);
        break;
      case 'leftBattlefield': {
        const defId = defIdOf(e.iid);
        if (e.to === 'hand' && defId) known(e.player).push(defId);
        break;
      }
      case 'cardGained':
        if (e.to === 'hand') known(e.player).push(e.defId);
        break;
    }
  }

  // Safety net: never claim more copies than the hand holds.
  for (const p of [0, 1] as const) {
    const hand = s.players[p].hand.map(defIdOf);
    const clamped: string[] = [];
    for (const defId of known(p)) {
      const i = hand.indexOf(defId);
      if (i >= 0) {
        hand.splice(i, 1);
        clamped.push(defId);
      }
    }
    s.players[p].knownByOpponent = clamped;
  }
}
