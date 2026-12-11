/*
 * The WebSocket protocol between the game server and its clients (the web app now, the agent
 * adapter later). Everything a client receives is built from what its seat may see: its view,
 * its legal actions, and events and log lines redacted for it.
 */
import type { Action, GameEvent, GameView, LaneOutcome, PlayerId } from '@acg/engine';
import type { RoomInfo } from './room';

export type { ClockState } from './clock';
export type { RoomInfo, RoomSettings } from './room';

/** Messages from a client. */
export type ClientMessage =
  /**
   * Take a seat. Must come first; the token is the seat's secret. `name` names the player, if the
   * game is still waiting in its lobby.
   */
  | { type: 'join'; room: string; token: string; name?: string }
  /**
   * Play an action for your seat. `version` is the version of the state the client acted on;
   * if the game has moved on since, the action is rejected rather than misapplied.
   */
  | { type: 'act'; action: Action; version: number }
  /** Why would this action be illegal? Answered with `explained`. */
  | { type: 'explain'; id: number; action: Action }
  /**
   * How the combat lanes would look after playing a card on a target (hover previews). Answered
   * with `previewed`: lane outcomes only, null for anything else.
   */
  | { type: 'preview'; id: number; action: Action };

/** Messages from the server. */
export type ServerMessage =
  | { type: 'joined'; room: string; seat: PlayerId; names: [string, string] }
  /**
   * The room: names, whether both players are here, settings and the clock. Sent on joining, when
   * someone joins, and after every change to the game (after the `state` it goes with).
   */
  | ({ type: 'room' } & RoomInfo)
  /**
   * The game as this seat sees it. Sent on joining and after every change. `events` and `log`
   * are what happened since the previous `state` message on this connection (on joining: no
   * events, and the whole log so far).
   */
  | {
      type: 'state';
      version: number;
      view: GameView;
      legal: Action[];
      events: GameEvent[];
      log: string[];
    }
  /** An `act` that wasn't applied. The game is unchanged. */
  | { type: 'rejected'; version: number; error: string }
  | { type: 'explained'; id: number; reason: string | null }
  | { type: 'previewed'; id: number; lanes: LaneOutcome[] | null }
  /** A protocol problem (bad message, unknown room, wrong token). */
  | { type: 'error'; message: string };

/** `POST /api/rooms` response: a new game and the secret token of each seat. */
export interface CreatedRoom {
  room: string;
  names: [string, string];
  tokens: [string, string];
}

/**
 * `POST /api/rooms` body (all optional). With `lobby`, the game waits until both seats have joined
 * (and each player may name themselves when joining); without it, it starts right away.
 */
export interface CreateRoomRequest {
  names?: [string, string];
  seed?: number;
  lobby?: boolean;
  /** Chess clock (see RoomSettings). */
  timer?: boolean;
}
