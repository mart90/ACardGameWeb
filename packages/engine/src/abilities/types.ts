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
  /** Extra stats `self` gets in a lane when fighting `opponent` (Pikeman vs cavalry). */
  laneMod?(s: GameState, self: InstanceId, opponent: InstanceId): StatDelta | null;
  /** Does this card give `creature` devotion (Monastery)? */
  grantsDevotion?(s: GameState, self: InstanceId, creature: InstanceId): boolean;
  /** Does this card prevent the lane damage of `attacker` (Castle)? */
  preventsDamageFrom?(s: GameState, self: InstanceId, attacker: InstanceId): boolean;
  /** Cost change for `card` in the owner's shop (Henry George). */
  shopCostMod?: number;
  /** Extra damage whenever any source deals damage to the owner's opponent (Attila the Hun). */
  damageBonus?: number;
  /** Extra cards whenever a card effect makes the owner draw two or more (Shakespeare). */
  effectDrawBonus?: number;
  /** Extra cards drawn at the end of the owner's turn (Machiavelli). */
  endTurnDrawBonus?: number;
  /** Leader that lets its owner spend currency for counters and win at a threshold (The Ancient). */
  worship?: { cost: number; countersToWin: number };

  // Triggers while active. They run as queued frames and may request decisions.
  onTurnStart?(ctx: Ctx, self: InstanceId, player: PlayerId): void;
  onCardPlayed?(ctx: Ctx, self: InstanceId, played: InstanceId, by: PlayerId): void;
  onCardBought?(ctx: Ctx, self: InstanceId, bought: InstanceId, by: PlayerId): void;
  /** After a player gains life from an effect (Socrates). */
  onLifeGained?(ctx: Ctx, self: InstanceId, player: PlayerId): void;
  onCombatStart?(ctx: Ctx, self: InstanceId): void;
  /** Just before combat resolves (Julius Caesar, Beethoven). */
  beforeResolution?(ctx: Ctx, self: InstanceId): void;
  /**
   * Runs (not queued) when combat resolves, right after the lane this unit attacks or blocks in
   * (Archer, Tree of life). It can't request decisions.
   */
  atResolution?(ctx: Ctx, self: InstanceId): void;
  /**
   * Runs (not queued) when combat resolves, after every lane (Flanking). It can't request
   * decisions.
   */
  afterLanes?(ctx: Ctx, self: InstanceId): void;
  /** Just after combat resolves, before cleanup (Thief, Charm, The Message, …). */
  afterResolution?(ctx: Ctx, self: InstanceId): void;
  /**
   * Runs (not queued) when this card's owner discards it from their hand (Dragon). Not when it
   * leaves play: "its owner discards it" (Snipe) or the discard pile after combat.
   */
  onDiscard?(ctx: Ctx, self: InstanceId, owner: PlayerId): void;
  /**
   * Leaders only. Runs (not queued) when its owner's turn ends, before the end-of-turn steps
   * (Gandhi). It can't request decisions.
   */
  atEndOfTurn?(ctx: Ctx, self: InstanceId, owner: PlayerId): void;

  /** Continuations for decisions and queued work, registered as "<cardId>:<name>". */
  handlers?: Record<string, Handler>;
}

export type TriggerHook =
  | 'onTurnStart'
  | 'onCardPlayed'
  | 'onCardBought'
  | 'onLifeGained'
  | 'onCombatStart'
  | 'beforeResolution'
  | 'afterResolution';
