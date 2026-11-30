import {
  applyAction,
  checkAction,
  getLegalActions,
  viewFor,
  type Action,
  type GameEvent,
  type GameState,
  type GameView,
  type PlayerId,
} from '@acg/engine';

export interface Snapshot {
  view: GameView;
  /** Everything the viewer may do right now. */
  legal: Action[];
}

export type DispatchResult =
  | { ok: true; events: GameEvent[]; before: GameState; after: GameState }
  | { ok: false; error: string };

/**
 * What the game UI talks to. Hot-seat implements it locally on the full game state, acting as
 * a tiny local server. The online client (phase 6) will implement the same calls over the
 * network, so the UI only ever sees views and legal actions.
 */
export interface GameClient {
  snapshot(viewer: PlayerId): Snapshot;
  dispatch(action: Action): DispatchResult;
  /** Why an action isn't allowed (null if it is). */
  explain(action: Action): string | null;
  /** The view after an action, without committing it (for previews like lane outcomes). */
  preview(action: Action, viewer: PlayerId): GameView | null;
}

export class HotSeatClient implements GameClient {
  readonly kind = 'hotseat';
  constructor(public state: GameState) {}

  snapshot(viewer: PlayerId): Snapshot {
    return { view: viewFor(this.state, viewer), legal: getLegalActions(this.state, viewer) };
  }

  dispatch(action: Action): DispatchResult {
    const before = this.state;
    const result = applyAction(before, action);
    if (!result.ok) return result;
    this.state = result.state;
    return { ok: true, events: result.events, before, after: result.state };
  }

  explain(action: Action): string | null {
    return checkAction(this.state, action);
  }

  preview(action: Action, viewer: PlayerId): GameView | null {
    const result = applyAction(this.state, action);
    return result.ok ? viewFor(result.state, viewer) : null;
  }
}
