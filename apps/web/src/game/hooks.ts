import type { Action, GameView, InstanceId, PlayerId } from '@acg/engine';
import { useMemo } from 'react';
import type { Snapshot } from './client';
import { useGame } from './store';

/** The current view and legal actions for whoever is looking at the screen. */
export function useSnapshot(): Snapshot | null {
  const client = useGame((s) => s.client);
  const version = useGame((s) => s.version);
  const viewer = useGame((s) => s.viewer);
  return useMemo(
    () => (client ? client.snapshot(viewer) : null),
    // `version` changes whenever the (mutable) client's state does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [client, version, viewer],
  );
}

/** Helpers over a snapshot that the board components share. */
export function snapshotHelpers({ view, legal }: Snapshot) {
  const me = view.viewer;
  const them: PlayerId = me === 0 ? 1 : 0;
  const defIdOf = (iid: InstanceId) => view.cards[iid]?.defId;

  /** Legal plays of a hand card, by target (undefined = no target). */
  const playsOf = (iid: InstanceId) =>
    legal.filter(
      (a): a is Extract<Action, { type: 'playCard' }> => a.type === 'playCard' && a.iid === iid,
    );

  const can = (pred: (a: Action) => boolean) => legal.some(pred);

  return { view, legal, me, them, defIdOf, playsOf, can };
}

export type Helpers = ReturnType<typeof snapshotHelpers>;

export function useHelpers(): Helpers | null {
  const snap = useSnapshot();
  return useMemo(() => (snap ? snapshotHelpers(snap) : null), [snap]);
}

/** Live stats for a creature on the battlefield (falls back to printed stats). */
export function liveStats(view: GameView, iid: InstanceId) {
  return view.derived.creatures[iid];
}
