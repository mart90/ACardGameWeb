import type { Illegal } from '../legal';
import type { Ctx } from '../ops';
import type { FrameData, GameState } from '../state';
import type { InstanceId, PlayerId } from '../types';

/** The answer to a decision. */
export interface Choice {
  cards: InstanceId[];
  options: string[];
}

/** Runs a queued frame, or resumes after a decision (with the player's choice). */
export type Handler = (ctx: Ctx, data: FrameData, choice: Choice) => void;

export interface StatDelta {
  power?: number;
  defense?: number;
}

/**
 * What a card does beyond its definition data. Every hook is optional.
 *
 * "Active" means the card is in its owner's leader slot (leaders) or on the battlefield
 * (creatures and supports). Static hooks and triggers only apply while the card is active.
 * Triggers resolve last-in-play first.
 */
export interface Ability {
  /** Extra requirements to play the card (e.g. Snipe needs a creature in play). */
  canPlay?(s: GameState, self: InstanceId, p: PlayerId): Illegal;
  /** Runs when the card is played, after it has moved to its zone. May request decisions. */
  onPlay?(ctx: Ctx, self: InstanceId, p: PlayerId): void;
  /** Runs when the card is bought, with the price actually paid. */
  onBuy?(ctx: Ctx, self: InstanceId, p: PlayerId, paid: number): void;
  /** Currency value when played, for cards whose value isn't fixed. */
  value?(s: GameState, self: InstanceId, p: PlayerId): number;

  // Static effects while active.
  /** Stat change this card gives to `creature` (which may be itself). */
  statMod?(s: GameState, self: InstanceId, creature: InstanceId): StatDelta | null;
  /** Extra defense `self` gets in a lane against `opponent` (Pikeman vs cavalry). */
  laneDefense?(s: GameState, self: InstanceId, opponent: InstanceId): number;
  /** Does this card prevent the lane damage of `attacker` (Castle)? */
  preventsDamageFrom?(s: GameState, self: InstanceId, attacker: InstanceId): boolean;
  /** Cost change for `card` in the owner's shop (Beethoven). */
  shopCostMod?: number;
  /** Extra damage whenever the owner deals damage to the opponent (Osama Bin Laden). */
  damageBonus?: number;
  /** Extra cards whenever a card effect makes the owner draw (Socrates). */
  effectDrawBonus?: number;
  /** Extra cards drawn at the end of the owner's turn (Moses). */
  endTurnDrawBonus?: number;
  /** Leader that lets its owner spend currency for counters and win at a threshold (Eva). */
  worship?: { cost: number; countersToWin: number };

  // Triggers while active. They run as queued frames and may request decisions.
  onTurnStart?(ctx: Ctx, self: InstanceId, player: PlayerId): void;
  onCardPlayed?(ctx: Ctx, self: InstanceId, played: InstanceId, by: PlayerId): void;
  onCardBought?(ctx: Ctx, self: InstanceId, bought: InstanceId, by: PlayerId): void;
  onCombatStart?(ctx: Ctx, self: InstanceId): void;
  /** Just before combat resolves (Julius Caesar, Lifelink). */
  beforeResolution?(ctx: Ctx, self: InstanceId): void;
  /** After lanes resolve, before cleanup (Archer, Vigilance, Wololo, …). */
  onCombatEnd?(ctx: Ctx, self: InstanceId): void;

  /** Continuations for decisions and queued work, registered as "<cardId>:<name>". */
  handlers?: Record<string, Handler>;
}

export type TriggerHook =
  | 'onTurnStart'
  | 'onCardPlayed'
  | 'onCardBought'
  | 'onCombatStart'
  | 'beforeResolution'
  | 'onCombatEnd';
