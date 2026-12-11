import type { GameEvent, InstanceId, PlayerId } from '@acg/engine';
import { CARD_TEXT } from './cards';

export interface LogContext {
  playerName(p: PlayerId): string;
  /** Card id for an instance, if the reader can see it. */
  defIdOf(iid: InstanceId): string | undefined;
}

const nameOfDef = (defId: string) => CARD_TEXT[defId]?.name ?? defId;

function cardName(ctx: LogContext, iid: InstanceId): string {
  const defId = ctx.defIdOf(iid);
  return defId ? nameOfDef(defId) : 'a card';
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const PAYMENT: Record<string, string> = {
  free: 'for free',
  currency: 'for 1 currency',
  life: 'for 3 life',
  effect: '',
  setup: '',
};

/**
 * One human-readable log line for an event, or null for events that are only bookkeeping (the
 * log would be noisy otherwise).
 */
export function describeEvent(e: GameEvent, ctx: LogContext): string | null {
  const who = (p: PlayerId) => ctx.playerName(p);
  const card = (iid: InstanceId) => cardName(ctx, iid);
  switch (e.type) {
    case 'gameStarted':
      return `${who(e.startingPlayer)} goes first.`;
    case 'turnStarted':
      return `— ${who(e.player)}'s turn —`;
    case 'cardsDrawn':
      return `${who(e.player)} draws ${plural(e.count, 'card')}.`;
    case 'deckReshuffled':
      return `${who(e.player)} shuffles their discard pile into a new deck.`;
    case 'cardPlayed':
      return e.target === undefined
        ? `${who(e.player)} plays ${nameOfDef(e.defId)}.`
        : `${who(e.player)} plays ${nameOfDef(e.defId)} on ${card(e.target)}.`;
    case 'cardMoved': {
      // Resolved instant supports leaving with the rest of combat: not worth a line. A card
      // from the deck (Socrates) already has its own line.
      if (e.from === 'setAside' || e.from === 'deck') return null;
      const name = nameOfDef(e.defId);
      if (e.to === 'exile') return `${name} is exiled.`;
      if (e.to === 'hand')
        return `${name} goes to ${e.player === null ? 'a' : `${who(e.player)}'s`} hand.`;
      if (e.to === 'discard') return `${name} is discarded.`;
      return null;
    }
    case 'cardGained':
      return `${who(e.player)} gains ${nameOfDef(e.defId)}.`;
    case 'topCardLooked':
      if (e.revealed)
        return `${who(e.player)} reveals ${nameOfDef(e.defId!)} from the top of their deck and puts it into their hand.`;
      return e.defId
        ? `${who(e.player)} looks at the top card of their deck: ${nameOfDef(e.defId)}.`
        : `${who(e.player)} looks at the top card of their deck.`;
    case 'cardsRevealed':
      return `${who(e.to)} looks at ${e.to === e.owner ? 'their own' : `${who(e.owner)}'s`} cards.`;
    case 'combatStarted':
      return `${who(e.attacker)} attacks!`;
    case 'enteredAsCopy':
      return `${who(e.player)}'s ${nameOfDef('copy')} enters play as a copy of ${nameOfDef(e.defId)}.`;
    case 'blockDeclared':
      return `${card(e.blocker)} blocks ${card(e.attacker)}.`;
    case 'creatureModified': {
      if (e.unblockable) return `${card(e.iid)} can't be blocked.`;
      if (e.devotion) return `${card(e.iid)} has devotion.`;
      const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
      return `${card(e.iid)} gets ${sign(e.power)}/${sign(e.defense)}.`;
    }
    case 'passed':
      return `${who(e.player)} passes.`;
    case 'timedOut':
      return `${who(e.player)} ran out of time.`;
    case 'laneResolved': {
      const o = e.outcome;
      const name = card(o.attacker);
      if (o.prevented) return `${name}'s damage is prevented.`;
      if (o.blocked && o.damage > 0) return `${name} is blocked but overwhelms for ${o.damage}.`;
      if (o.blocked) return `${name} is blocked.`;
      return o.damage > 0 ? `${name} deals ${o.damage}.` : `${name} deals no damage.`;
    }
    case 'leftBattlefield':
      if (e.reason === 'died') return `${card(e.iid)} is destroyed.`;
      if (e.to === 'hand') return `${card(e.iid)} returns to ${who(e.player)}'s hand.`;
      if (e.reason === 'effect' && e.to === 'discard') return `${card(e.iid)} is discarded.`;
      if (e.to === 'exile') return `${card(e.iid)} is exiled.`;
      return null;
    case 'combatEnded':
      return `Combat ends: ${plural(e.damage, 'damage', 'damage')} dealt.`;
    case 'cardBought':
      return `${who(e.player)} buys ${nameOfDef(e.defId)} for ${e.cost}.`;
    case 'cardExiled':
      return `${nameOfDef(e.defId)} is removed from the game.`;
    case 'shopRefreshed':
      if (e.payment === 'setup') return null;
      return (
        `${who(e.player)} refreshes their shop from the ${e.tier}-cost pile ${PAYMENT[e.payment] ?? ''}`.trimEnd() +
        '.'
      );
    case 'shopUpgraded':
      return `${who(e.player)} upgrades their shop to level ${e.level}.`;
    case 'turnEffect':
      switch (e.effect.kind) {
        case 'shopDiscount':
          return `${who(e.player)}'s shop costs ${e.effect.amount} less this turn.`;
        case 'freeTrade':
          return `${who(e.player)} can buy from shop discard piles this turn.`;
      }
      return null;
    case 'worshipped':
      return `${who(e.player)} worships (${e.counters}/10).`;
    case 'lifeChanged':
      return e.delta < 0
        ? `${who(e.player)} loses ${-e.delta} life (${e.life}).`
        : `${who(e.player)} gains ${e.delta} life (${e.life}).`;
    case 'gameEnded':
      return `${who(e.winner)} wins${END_REASONS[e.reason]}`;
    default:
      return null;
  }
}

const END_REASONS: Record<string, string> = {
  life: '!',
  concede: ' by concession.',
  alternateWin: ' with a special victory!',
};
