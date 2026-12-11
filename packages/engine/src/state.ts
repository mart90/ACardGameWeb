import type { RngState } from './rng';
import type { RulesConfig } from './rules';
import type { InstanceId, PlayerId, Tier } from './types';

/** A physical card in this game. Everything else about it comes from its definition. */
export interface CardInstance {
  readonly iid: InstanceId;
  /**
   * The card's definition. Only Imitate changes it: while it's in play as a copy of a unit,
   * this is that unit's id, and `printedId` keeps its own until it leaves the battlefield.
   */
  defId: string;
  /** The card's own id while it's in play as a copy of another card (Imitate). */
  printedId?: string;
  /** null while the card is in the shared shop pool and nobody has bought it. */
  owner: PlayerId | null;
  /** Tokens stop existing when they leave the battlefield. */
  token?: true;
  /** Counters on the card (The Ancient's worship counters). */
  counters?: number;
  /** When the card last entered the leader slot or battlefield; orders triggers (last in, first). */
  enteredAt?: number;
}

export interface PlayerState {
  life: number;
  hand: InstanceId[];
  /** Index 0 is the top of the deck. */
  deck: InstanceId[];
  discard: InstanceId[];
  /** "Played this turn": separate from the discard pile until end of turn. */
  played: InstanceId[];
  leader: InstanceId | null;
  shop: InstanceId[];
  shopLevel: Tier;
  /** Currency pool for this turn. */
  currency: number;
  freeRefreshes: number;
  /** Every card this player has on the battlefield during combat (creatures and supports). */
  battlefield: InstanceId[];
  /** A player can start combat once per turn. */
  attackedThisTurn: boolean;
  /**
   * Card ids (not instances) in this player's hand that the opponent knows about: revealed, or
   * returned to hand from a public zone. Tracked by name so it never reveals which copy is which:
   * when the player plays or discards a card with that name, one known copy is forgotten.
   */
  knownByOpponent: string[];
  /**
   * Card ids (not instances) bought this turn, in order. Buying is public; ids rather than
   * instances, because a bought card can later be shuffled out of sight.
   */
  bought: string[];
  /** What this player played and bought on their last turn, by card id. */
  lastTurn: TurnSummary | null;
}

/** A finished turn's plays and buys, by card id, for the board to show until the next one. */
export interface TurnSummary {
  played: string[];
  bought: string[];
}

/** Per-creature combat state. Cleared when combat ends. */
export interface CombatCardState {
  /** Temporary stat changes from effects (Squire, Paladin, Hero, Julius Caesar, …). */
  power?: number;
  defense?: number;
  unblockable?: boolean;
  /** Has devotion from an effect (Monk's next unit, Beethoven). */
  devotion?: boolean;
  /** Monk: has already given devotion to the next unit its owner played. */
  devotionGiven?: boolean;
  /** An attacker whose lane resolved unblocked (Flanking). */
  unblocked?: boolean;
  /** Dealt damage to the defending player this combat. */
  dealtDamage?: boolean;
  /** Options chosen when the card was played (Wisdom). */
  choices?: string[];
  /** Goes to its owner's hand when combat is cleaned up (Vigilance). */
  returnToHand?: boolean;
  /** Blocked an attacker successfully: that attacker's power when its lane resolved (Tree of life). */
  blockedPower?: number;
}

/**
 * Combat structure. Which cards are on the battlefield is tracked by each player's `battlefield`
 * zone; this records how they relate to each other.
 */
export interface CombatState {
  attacker: PlayerId;
  defender: PlayerId;
  /** Who may play a card or pass next. Players alternate after every play or pass. */
  priority: PlayerId;
  /** True if the previous combat action was a pass. A second consecutive pass resolves combat. */
  lastActionWasPass: boolean;
  /** Attacking creatures, in the order they were played. */
  attackers: InstanceId[];
  /** Attacking creature → creatures blocking it. */
  blockers: Record<InstanceId, InstanceId[]>;
  /** Creature → supports attached to it. */
  attachments: Record<InstanceId, InstanceId[]>;
  cardState: Record<InstanceId, CombatCardState>;
  /** Creatures returned to hand that can't be played again this combat (Rout). */
  noReplay: InstanceId[];
  /** How many creatures the attacker has played this combat (Charlemagne). */
  attackerCreaturesPlayed: number;
  /**
   * Instant supports that have resolved this combat. They're out of play until cleanup, then go
   * where their player's other combat cards go, so they can't be drawn and played again this
   * combat (rules reference 6h).
   */
  setAside: InstanceId[];
}

/** Effects that last until the end of the current turn, for the turn player. */
export type TurnEffect = { kind: 'shopDiscount'; amount: number } | { kind: 'freeTrade' };

export interface TurnState {
  /** Currency cards played this turn and the value each one added. */
  currencyPlayed: { iid: InstanceId; value: number }[];
  effects: TurnEffect[];
}

export type FrameValue =
  number | string | boolean | null | FrameValue[] | { [key: string]: FrameValue };
export type FrameData = { [key: string]: FrameValue };

/** A unit of pending work, run by a registered handler. Plain data, so it survives serialization. */
export interface Frame {
  handler: string;
  data: FrameData;
}

/** A choice the engine is waiting for. Answered with a `decide` action. */
export interface Decision {
  id: number;
  player: PlayerId;
  /** The card asking. */
  source: InstanceId;
  /** Content key for the prompt text, e.g. "spy.choose". */
  prompt: string;
  kind: 'cards' | 'options';
  /** Candidates, for kind 'cards'. */
  cards: InstanceId[];
  /** Option keys, for kind 'options'. */
  options: string[];
  min: number;
  max: number;
  /** Extra cards shown to the deciding player only (e.g. the opponent's hand for Spy). */
  revealed: InstanceId[];
  resume: Frame;
}

export type EndReason = 'life' | 'concede' | 'alternateWin';

export type GameStatus =
  { kind: 'playing' } | { kind: 'finished'; winner: PlayerId; reason: EndReason };

/**
 * The complete game. Plain JSON-serializable data: no classes, no functions, no Maps.
 * Treat it as immutable from the outside; the reducer clones before changing anything.
 */
export interface GameState {
  rules: RulesConfig;
  rng: RngState;
  nextIid: InstanceId;
  /** Sequence counter for `enteredAt` and decision ids. */
  seq: number;
  cards: Record<InstanceId, CardInstance>;
  players: [PlayerState, PlayerState];
  /** Face-down shop piles by tier. Index 0 is the top. */
  shopPiles: Record<Tier, InstanceId[]>;
  /** Face-up shop discard piles by tier. */
  shopDiscards: Record<Tier, InstanceId[]>;
  /** Cards removed from the game. */
  exile: InstanceId[];
  startingPlayer: PlayerId;
  turnPlayer: PlayerId;
  /** Counts player-turns from 1: turn 1 is the starting player's first turn. */
  turnNumber: number;
  turn: TurnState;
  /** Set while a combat is in progress. */
  combat: CombatState | null;
  /** The decision being waited for, and the work queued behind it (top of stack is last). */
  pending: { decision: Decision | null; stack: Frame[] };
  status: GameStatus;
}
