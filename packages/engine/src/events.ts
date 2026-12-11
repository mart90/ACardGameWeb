import type { RefreshPayment } from './actions';
import type { EndReason, TurnEffect } from './state';
import type { InstanceId, PlayerId, Tier } from './types';

/** `damage` is damage dealt by a card or combat; `effect` is gain/loss written on a card. */
export type LifeChangeCause = 'fatigue' | 'refresh' | 'combat' | 'damage' | 'effect';

/** Zones a card can be in, for movement events. */
export type ZoneName =
  | 'hand'
  | 'deck'
  | 'discard'
  | 'played'
  | 'exile'
  | 'shop'
  | 'battlefield'
  | 'shopPile'
  | 'shopDiscard'
  /** Resolved instant supports, until combat cleanup. */
  | 'setAside';

/** Where a card went when it left the battlefield. `gone` = a token ceasing to exist. */
export type BattlefieldExit = 'played' | 'discard' | 'exile' | 'hand' | 'gone';

export type RemovalReason =
  /** Defense dropped to 0 or below. */
  | 'died'
  /** It was attached to, or blocking, a creature that left the battlefield. */
  | 'followedHost'
  /** A keyword such as exileWhenBlocked. */
  | 'keyword'
  /** A card effect (Snipe, Rout, Vigilance, Charm, …). */
  | 'effect'
  /** Normal end-of-combat cleanup. */
  | 'combatEnded';

/** The result of one attacking creature's lane, also used for the UI's live outcome preview. */
export interface LaneOutcome {
  attacker: InstanceId;
  blockers: InstanceId[];
  /** Attacker power, never below 0. */
  power: number;
  /** Attacker defense, including lane-specific bonuses (Pikeman vs cavalry). */
  defense: number;
  /** Total blocker power, never below 0. */
  blockPower: number;
  blockDefense: number;
  blocked: boolean;
  /** Damage prevented by an effect (Castle). */
  prevented: boolean;
  /** Damage to the defending player, before damage bonuses (Attila the Hun). */
  damage: number;
}

/**
 * What happened, in order. The UI animates these and the log renders them (wording comes from
 * @acg/content). Use `eventsFor` to redact them before showing them to a player.
 */
export type GameEvent =
  | { type: 'gameStarted'; startingPlayer: PlayerId }
  | { type: 'turnStarted'; player: PlayerId; turnNumber: number }
  | { type: 'turnEnded'; player: PlayerId }
  /** `iids` is null in redacted events: the viewer only learns how many cards were drawn. */
  | { type: 'cardsDrawn'; player: PlayerId; count: number; iids: InstanceId[] | null }
  | { type: 'deckReshuffled'; player: PlayerId; count: number }
  | {
      type: 'cardPlayed';
      player: PlayerId;
      iid: InstanceId;
      defId: string;
      target?: InstanceId;
    }
  /** A card moved between zones because of an effect. */
  | {
      type: 'cardMoved';
      player: PlayerId | null;
      iid: InstanceId;
      defId: string;
      from: ZoneName;
      to: ZoneName;
    }
  /** A new card was created (Silver, Gold, The Messiah). */
  | { type: 'cardGained'; player: PlayerId; iid: InstanceId; defId: string; to: ZoneName }
  /** Imitate entered play as a copy of `of`, a unit with id `defId`. */
  | {
      type: 'enteredAsCopy';
      player: PlayerId;
      iid: InstanceId;
      defId: string;
      of: InstanceId;
    }
  /**
   * A player looks at the top card of their deck (Socrates). A currency card is `revealed` to both
   * players; otherwise only the player sees it, and `iid` and `defId` are null for the opponent.
   */
  | {
      type: 'topCardLooked';
      player: PlayerId;
      iid: InstanceId | null;
      defId: string | null;
      revealed: boolean;
    }
  /** `iids` is null in redacted events. */
  | {
      type: 'cardsRevealed';
      to: PlayerId;
      owner: PlayerId;
      count: number;
      iids: InstanceId[] | null;
    }
  | { type: 'decisionRequested'; player: PlayerId; source: InstanceId; prompt: string }
  | { type: 'combatStarted'; attacker: PlayerId; defender: PlayerId }
  | { type: 'creatureAttacking'; player: PlayerId; iid: InstanceId }
  | { type: 'blockDeclared'; player: PlayerId; blocker: InstanceId; attacker: InstanceId }
  | { type: 'supportAttached'; player: PlayerId; support: InstanceId; creature: InstanceId }
  | { type: 'supportInPlay'; player: PlayerId; iid: InstanceId }
  | {
      type: 'creatureModified';
      iid: InstanceId;
      power: number;
      defense: number;
      unblockable?: boolean;
      devotion?: boolean;
      source: InstanceId;
    }
  | { type: 'passed'; player: PlayerId }
  /** The player's clock ran out; the game acts for them (see the `timeout` action). */
  | { type: 'timedOut'; player: PlayerId }
  | { type: 'laneResolved'; outcome: LaneOutcome }
  | {
      type: 'leftBattlefield';
      player: PlayerId;
      iid: InstanceId;
      to: BattlefieldExit;
      reason: RemovalReason;
    }
  | { type: 'combatEnded'; attacker: PlayerId; damage: number }
  | { type: 'currencyChanged'; player: PlayerId; delta: number; total: number }
  | {
      type: 'cardBought';
      player: PlayerId;
      iid: InstanceId;
      defId: string;
      cost: number;
      source: 'shop' | 'supply' | 'shopDiscard';
    }
  | { type: 'cardsDiscarded'; player: PlayerId; iids: InstanceId[]; from: 'played' }
  | { type: 'cardExiled'; player: PlayerId | null; iid: InstanceId; defId: string }
  | {
      type: 'shopRefreshed';
      player: PlayerId;
      tier: Tier;
      payment: RefreshPayment | 'setup' | 'effect';
      discarded: InstanceId[];
      dealt: InstanceId[];
    }
  | { type: 'shopPileReshuffled'; tier: Tier; count: number }
  | { type: 'shopUpgraded'; player: PlayerId; level: Tier; cost: number }
  | { type: 'turnEffect'; player: PlayerId; effect: TurnEffect; source: InstanceId }
  | { type: 'worshipped'; player: PlayerId; counters: number }
  | {
      type: 'lifeChanged';
      player: PlayerId;
      delta: number;
      life: number;
      cause: LifeChangeCause;
      source?: InstanceId;
    }
  | { type: 'gameEnded'; winner: PlayerId; reason: EndReason };
