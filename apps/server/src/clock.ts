import type { PlayerId } from '@acg/engine';

/** Each player's time bank at the start of the game. */
export const CLOCK_START_MS = 5 * 60_000;
/** Added to a player's bank when their turn ends. */
export const CLOCK_INCREMENT_MS = 60_000;
/** Whatever is left in your bank, you get at least this long for your turn... */
export const CLOCK_TURN_MIN_MS = 30_000;
/** ...and at least this long for each decision in combat (or on the opponent's turn). */
export const CLOCK_DECISION_MIN_MS = 10_000;

/** Wall-clock time and timers, injectable so tests can control time. */
export interface TimeSource {
  now(): number;
  /** Calls `fn` after `ms` milliseconds. Returns a function that cancels it. */
  schedule(fn: () => void, ms: number): () => void;
}

export const realTime: TimeSource = {
  now: () => Date.now(),
  schedule(fn, ms) {
    const handle = setTimeout(fn, ms);
    return () => clearTimeout(handle);
  },
};

/** What clients are told about the clock. `remaining` is as of the moment it was sent. */
export interface ClockState {
  remaining: [number, number];
  /** Whose time is running, or null (game not started, or over). */
  running: PlayerId | null;
}

/**
 * A chess clock: two time banks, at most one running. It only keeps time; the room decides whose
 * time runs and what happens when it runs out.
 */
export class GameClock {
  private running: PlayerId | null = null;
  private since = 0;
  private cancelTimer: (() => void) | null = null;

  constructor(
    /** Each bank as of `since` (for the running player) or now (for the other). */
    private readonly banks: [number, number],
    private readonly time: TimeSource,
    private readonly onExpired: (player: PlayerId) => void,
  ) {}

  /** Charges the time since the last change to the running player. */
  private settle(): void {
    if (this.running === null) return;
    const now = this.time.now();
    this.banks[this.running] = Math.max(0, this.banks[this.running] - (now - this.since));
    this.since = now;
  }

  /** Starts `player`'s time (stopping the other's), or stops both with null. */
  run(player: PlayerId | null): void {
    this.settle();
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.running = player;
    this.since = this.time.now();
    if (player === null) return;
    this.cancelTimer = this.time.schedule(() => {
      this.cancelTimer = null;
      this.settle();
      this.banks[player] = 0;
      this.onExpired(player);
    }, this.banks[player]);
  }

  add(player: PlayerId, ms: number): void {
    this.settle();
    this.banks[player] += ms;
    // The running player's timer was set for their old bank.
    if (player === this.running) this.run(player);
  }

  /** Tops `player`'s bank up to at least `ms`. */
  ensure(player: PlayerId, ms: number): void {
    this.settle();
    if (this.banks[player] >= ms) return;
    this.banks[player] = ms;
    if (player === this.running) this.run(player);
  }

  state(): ClockState {
    this.settle();
    return { remaining: [this.banks[0], this.banks[1]], running: this.running };
  }

  stop(): void {
    this.run(null);
  }
}
