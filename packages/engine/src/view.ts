import type { RefreshPayment } from './actions';
import type { Subtype } from './cards/types';
import { defenseOf, laneOutcome, powerOf, subtypesOf } from './combat-rules';
import type { GameEvent, LaneOutcome } from './events';
import { refreshPayments } from './legal';
import {
  awaitingPlayer,
  costOf,
  currencyValueOf,
  defOf,
  effectiveShopLevel,
  upgradeCost,
} from './queries';
import type {
  CardInstance,
  CombatState,
  GameState,
  GameStatus,
  TurnEffect,
  TurnSummary,
} from './state';
import type { InstanceId, PlayerId, Tier } from './types';
import { PLAYERS, TIERS } from './types';

export interface PlayerView {
  life: number;
  /** Only set for the viewer's own hand. */
  hand: InstanceId[] | null;
  handCount: number;
  deckCount: number;
  discard: InstanceId[];
  played: InstanceId[];
  leader: InstanceId | null;
  shop: InstanceId[];
  shopLevel: Tier;
  currency: number;
  freeRefreshes: number;
  battlefield: InstanceId[];
  attackedThisTurn: boolean;
  /**
   * Card ids in this player's hand that their opponent knows about (by name, never by instance).
   * For the viewer's opponent, this is what the viewer has seen in their hand.
   */
  knownHand: string[];
  /** Card ids bought this turn (public). */
  bought: string[];
  /** What this player played and bought on their last turn, by card id (public). */
  lastTurn: TurnSummary | null;
}

/**
 * What one player is allowed to see. UIs only ever get views, even in hot-seat, so moving to a
 * server-authoritative online mode needs no UI changes.
 */
export interface GameView {
  viewer: PlayerId;
  /** Only cards the viewer can see. Hidden cards (opponent's hand, decks, shop piles) are absent. */
  cards: Record<InstanceId, CardInstance>;
  players: [PlayerView, PlayerView];
  shopPileCounts: Record<Tier, number>;
  shopDiscards: Record<Tier, InstanceId[]>;
  exile: InstanceId[];
  startingPlayer: PlayerId;
  turnPlayer: PlayerId;
  turnNumber: number;
  awaiting: PlayerId | null;
  /** Combat structure is fully public. */
  combat: CombatState | null;
  /** The pending decision. Its cards are only shown to the deciding player. */
  decision: DecisionView | null;
  /** Effects lasting until the end of this turn (Merchant, Breakthrough, Free trade). */
  turnEffects: TurnEffect[];
  /** Public numbers computed by the engine, so UIs never need engine queries on hidden state. */
  derived: DerivedView;
  status: GameStatus;
}

export interface CreatureStats {
  power: number;
  defense: number;
  subtypes: Subtype[];
  unblockable: boolean;
}

export interface DerivedView {
  /** Current stats of every creature on the battlefield. */
  creatures: Record<InstanceId, CreatureStats>;
  /** How each attacking creature's lane would resolve right now. */
  lanes: LaneOutcome[];
  /** Current cost of visible buyable cards (shops, shop discards, the viewer's hand). */
  costs: Record<InstanceId, number | null>;
  /** Shop level each player can refresh from right now (Breakthrough can raise it). */
  effectiveShopLevel: [Tier, Tier];
  upgradeCost: [number, number];
  /** How the viewer could pay for a refresh right now. */
  refreshPayments: RefreshPayment[];
  /**
   * What each currency card in the viewer's hand would add if played right now (Cobalt and
   * Black market vary), and what each currency card played this turn actually added.
   */
  currencyValues: Record<InstanceId, number>;
}

export interface DecisionView {
  id: number;
  player: PlayerId;
  source: InstanceId;
  prompt: string;
  kind: 'cards' | 'options';
  options: string[];
  min: number;
  max: number;
  /** Candidate cards; null for the other player. */
  cards: InstanceId[] | null;
  /** Cards shown to the decider (e.g. the opponent's hand for Spy); null for the other player. */
  revealed: InstanceId[] | null;
}

export function viewFor(s: GameState, viewer: PlayerId): GameView {
  const visible = new Set<InstanceId>();
  const show = (ids: Iterable<InstanceId>) => {
    for (const id of ids) visible.add(id);
  };

  const players = PLAYERS.map((p): PlayerView => {
    const ps = s.players[p];
    const own = p === viewer;
    if (own) show(ps.hand);
    show(ps.discard);
    show(ps.played);
    show(ps.shop);
    show(ps.battlefield);
    if (ps.leader !== null) visible.add(ps.leader);
    return {
      life: ps.life,
      hand: own ? [...ps.hand] : null,
      handCount: ps.hand.length,
      deckCount: ps.deck.length,
      discard: [...ps.discard],
      played: [...ps.played],
      leader: ps.leader,
      shop: [...ps.shop],
      shopLevel: ps.shopLevel,
      currency: ps.currency,
      freeRefreshes: ps.freeRefreshes,
      battlefield: [...ps.battlefield],
      attackedThisTurn: ps.attackedThisTurn,
      knownHand: [...ps.knownByOpponent],
      bought: [...ps.bought],
      lastTurn: ps.lastTurn && { played: [...ps.lastTurn.played], bought: [...ps.lastTurn.bought] },
    };
  }) as [PlayerView, PlayerView];

  const shopPileCounts = {} as Record<Tier, number>;
  const shopDiscards = {} as Record<Tier, InstanceId[]>;
  for (const tier of TIERS) {
    shopPileCounts[tier] = s.shopPiles[tier].length;
    shopDiscards[tier] = [...s.shopDiscards[tier]];
    show(s.shopDiscards[tier]);
  }
  show(s.exile);

  const d = s.pending.decision;
  const mine = d?.player === viewer;
  if (d && mine) {
    show(d.cards);
    show(d.revealed);
    visible.add(d.source);
  }
  const decision: DecisionView | null = d
    ? {
        id: d.id,
        player: d.player,
        source: d.source,
        prompt: d.prompt,
        kind: d.kind,
        options: [...d.options],
        min: d.min,
        max: d.max,
        cards: mine ? [...d.cards] : null,
        revealed: mine ? [...d.revealed] : null,
      }
    : null;

  const cards: Record<InstanceId, CardInstance> = {};
  for (const iid of visible) cards[iid] = { ...s.cards[iid]! };

  return {
    viewer,
    cards,
    players,
    shopPileCounts,
    shopDiscards,
    exile: [...s.exile],
    startingPlayer: s.startingPlayer,
    turnPlayer: s.turnPlayer,
    turnNumber: s.turnNumber,
    awaiting: awaitingPlayer(s),
    combat: s.combat ? (JSON.parse(JSON.stringify(s.combat)) as CombatState) : null,
    decision,
    turnEffects: s.turn.effects.map((e) => ({ ...e })),
    derived: derive(s, viewer),
    status: s.status,
  };
}

function derive(s: GameState, viewer: PlayerId): DerivedView {
  const creatures: Record<InstanceId, CreatureStats> = {};
  for (const ps of s.players) {
    for (const iid of ps.battlefield) {
      if (defOf(s, iid).type !== 'creature') continue;
      creatures[iid] = {
        power: powerOf(s, iid),
        defense: defenseOf(s, iid),
        subtypes: subtypesOf(s, iid),
        unblockable: s.combat?.cardState[iid]?.unblockable === true,
      };
    }
  }
  const costs: Record<InstanceId, number | null> = {};
  const priced = [
    ...s.players[0].shop,
    ...s.players[1].shop,
    ...s.players[viewer].hand,
    ...TIERS.flatMap((t) => s.shopDiscards[t]),
  ];
  for (const iid of priced) costs[iid] = costOf(s, iid);
  const currencyValues: Record<InstanceId, number> = {};
  for (const iid of s.players[viewer].hand) {
    if (defOf(s, iid).type === 'currency') currencyValues[iid] = currencyValueOf(s, iid, viewer);
  }
  for (const { iid, value } of s.turn.currencyPlayed) currencyValues[iid] = value;
  return {
    creatures,
    lanes: (s.combat?.attackers ?? []).map((a) => laneOutcome(s, a)),
    costs,
    effectiveShopLevel: [effectiveShopLevel(s, 0), effectiveShopLevel(s, 1)],
    upgradeCost: [upgradeCost(s, 0), upgradeCost(s, 1)],
    refreshPayments: refreshPayments(s, viewer),
    currencyValues,
  };
}

/**
 * Redacts events for one viewer: the opponent's draws only reveal how many cards were drawn, and
 * cards revealed to one player stay hidden from everyone else.
 */
export function eventsFor(events: readonly GameEvent[], viewer: PlayerId): GameEvent[] {
  return events.map((e) => {
    if (e.type === 'cardsDrawn' && e.player !== viewer) return { ...e, iids: null };
    if (e.type === 'cardsRevealed' && e.to !== viewer && e.owner !== viewer) {
      return { ...e, iids: null };
    }
    return e;
  });
}
