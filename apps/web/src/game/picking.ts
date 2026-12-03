import type { DecisionView, GameView, InstanceId } from '@acg/engine';
import { useMemo } from 'react';
import type { GameCardProps } from './components/GameCard';
import type { Helpers } from './hooks';
import { useGame } from './store';

export interface DecisionLayout {
  decision: DecisionView;
  /**
   * True when every card the decision shows is already on screen (your hand, a shop, creatures
   * in combat, or the opponent's revealed hand), so it's answered on the board. Otherwise the
   * cards come from a pile (discard, deck, shop pile) and the picker dialog shows them.
   */
  inPlace: boolean;
  /** Revealed cards from the opponent's hand: shown face up in their fan while deciding. */
  theirHand: InstanceId[];
}

/** Where the viewer's pending decision is answered; null if the viewer has none. */
export function decisionLayout(view: GameView): DecisionLayout | null {
  const d = view.decision;
  if (!d || d.player !== view.viewer) return null;
  const me = view.viewer;
  const them = me === 0 ? 1 : 0;
  const mine = view.players[me];
  const theirs = view.players[them];

  // Cards of theirs in a public zone; any other revealed card of theirs is in their hand.
  const theirPublic = new Set([
    ...theirs.discard,
    ...theirs.played,
    ...theirs.shop,
    ...theirs.battlefield,
    ...view.exile,
    ...(theirs.leader === null ? [] : [theirs.leader]),
  ]);
  const theirHand = (d.revealed ?? []).filter(
    (iid) => view.cards[iid]?.owner === them && !theirPublic.has(iid),
  );

  const onScreen = new Set<InstanceId>([...(mine.hand ?? []), ...mine.shop, ...theirHand]);
  // Outside combat the battlefield isn't drawn.
  if (view.combat) for (const p of view.players) for (const iid of p.battlefield) onScreen.add(iid);

  const shown = [...(d.kind === 'cards' ? (d.cards ?? []) : []), ...(d.revealed ?? [])];
  return { decision: d, inPlace: shown.every((iid) => onScreen.has(iid)), theirHand };
}

export type Picker = ReturnType<typeof usePicker>;

/**
 * Answering a decision on the board. Null unless the viewer has a decision that's answered in
 * place. Components merge `cardProps(iid)` into their cards: candidates become clickable, the
 * rest dim.
 */
export function usePicker(h: Helpers) {
  const picked = useGame((s) => s.picked);
  const setPicked = useGame((s) => s.setPicked);
  const dispatch = useGame((s) => s.dispatch);
  const layout = useMemo(() => decisionLayout(h.view), [h.view]);
  if (!layout?.inPlace) return null;

  const d = layout.decision;
  const candidates = new Set(d.cards ?? []);
  // Where the cards to pick are, to tell the player where to look.
  const mine = h.view.players[h.me];
  const inZone = (zone: readonly InstanceId[]) => zone.some((iid) => candidates.has(iid));
  const where = [
    inZone(mine.hand ?? []) && 'your hand',
    inZone(mine.shop) && 'your shop',
    inZone(layout.theirHand) && "your opponent's hand",
    h.view.players.some((p) => inZone(p.battlefield)) && 'the battlefield',
  ].filter((w): w is string => typeof w === 'string');
  // Exactly one card or option: clicking it answers. Anything else needs a confirm.
  const instant = d.min === 1 && d.max === 1;
  const valid = picked.length >= d.min && picked.length <= d.max;

  const submit = (choice: (InstanceId | string)[]) =>
    dispatch(
      d.kind === 'cards'
        ? { type: 'decide', player: d.player, cards: choice as InstanceId[] }
        : { type: 'decide', player: d.player, options: choice as string[] },
    );

  const toggle = (x: InstanceId | string) => {
    if (instant) {
      submit([x]);
      return;
    }
    if (picked.includes(x)) setPicked(picked.filter((y) => y !== x));
    // Single choice: picking replaces the previous pick.
    else if (d.max === 1) setPicked([x]);
    else if (picked.length < d.max) setPicked([...picked, x]);
  };

  const cardProps = (iid: InstanceId): Partial<GameCardProps> => {
    if (d.kind !== 'cards') return {};
    if (!candidates.has(iid)) {
      return { dimmed: true, playable: false, selected: false, onClick: undefined };
    }
    const on = picked.includes(iid);
    return {
      dimmed: false,
      playable: false,
      selected: on,
      targetable: !on,
      onClick: () => toggle(iid),
    };
  };

  /** The main button: Confirm (or Choose none) when the choice needs confirming. */
  const main: { label: string; action?: () => void } = instant
    ? { label: 'Choosing…' }
    : {
        label: picked.length === 0 && d.min === 0 ? 'Choose none' : 'Confirm',
        action: valid ? () => submit(picked) : undefined,
      };

  return {
    decision: d,
    theirHand: layout.theirHand,
    where,
    picked,
    instant,
    toggle,
    cardProps,
    main,
  };
}
