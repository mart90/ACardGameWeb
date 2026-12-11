/*
 * Development-only helpers: load hand-built game situations for checking the UI, e.g. from the
 * browser console: `__acgDev.loadScenario('combat')`. Only imported in dev builds (see main.tsx).
 */
import {
  applyAction,
  awaitingPlayer,
  createGame,
  type Action,
  type GameState,
  type InstanceId,
  type PlayerId,
} from '@acg/engine';
import { HotSeatClient } from './client';
import { useGame } from './store';

type Zone = 'hand' | 'deck' | 'discard';

function give(s: GameState, p: PlayerId, defIds: string[], zone: Zone = 'hand'): InstanceId[] {
  return defIds.map((defId) => {
    const iid = s.nextIid++;
    s.cards[iid] = { iid, defId, owner: p };
    s.players[p][zone].push(iid);
    return iid;
  });
}

function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(`Scenario action failed: ${r.error}`);
  return r.state;
}

function setLeader(s: GameState, p: PlayerId, defId: string): void {
  const iid = s.nextIid++;
  s.cards[iid] = { iid, defId, owner: p, enteredAt: s.seq++ };
  s.players[p].leader = iid;
}

/** Player 0's turn, a few rounds in: varied hand, leaders, some money played. */
function midgame(): GameState {
  const s = structuredClone(createGame({ seed: 7, startingPlayer: 0 }).state);
  s.turnNumber = 9;
  s.players[0].shopLevel = 4;
  s.players[1].shopLevel = 3;
  s.players[1].life = 16;
  setLeader(s, 0, 'napoleon');
  setLeader(s, 1, 'cleopatra');
  give(s, 0, ['gold', 'knight', 'swordsman', 'rage', 'wall', 'reason', 'archer']);
  give(s, 0, ['horseman', 'well', 'market', 'silver'], 'discard');
  give(s, 0, ['silver', 'silver', 'squire', 'gold', 'trade'], 'deck');
  give(s, 1, ['pikeman', 'swordsman', 'snipe', 'silver', 'inspiration', 'wall']);
  give(s, 1, ['scout', 'silver', 'alms'], 'discard');
  give(s, 1, ['silver', 'well', 'knight'], 'deck');
  let state = s;
  const silver = state.players[0].hand[0]!; // a starting Silver
  state = act(state, { type: 'playCard', player: 0, iid: silver });
  const gold = state.players[0].hand.find((i) => state.cards[i]!.defId === 'gold')!;
  state = act(state, { type: 'playCard', player: 0, iid: gold });
  return state;
}

/** Player 0 attacks with two creatures; player 1 has blocked one and played a Wall. */
function combat(): GameState {
  let s = midgame();
  const find = (p: PlayerId, defId: string) =>
    s.players[p].hand.find((i) => s.cards[i]!.defId === defId)!;
  s = act(s, { type: 'playCard', player: 0, iid: find(0, 'knight') });
  const knight = s.combat!.attackers[0]!;
  s = act(s, { type: 'playCard', player: 1, iid: find(1, 'swordsman'), target: knight });
  s = act(s, { type: 'playCard', player: 0, iid: find(0, 'rage'), target: knight });
  s = act(s, {
    type: 'playCard',
    player: 1,
    iid: find(1, 'inspiration'),
    target: s.combat!.blockers[knight]![0]!,
  });
  s = act(s, { type: 'playCard', player: 0, iid: find(0, 'archer') });
  const archer = s.combat!.attackers[1]!;
  s = act(s, { type: 'playCard', player: 1, iid: find(1, 'pikeman'), target: archer });
  s = act(s, { type: 'pass', player: 0 });
  s = act(s, { type: 'playCard', player: 1, iid: find(1, 'wall') });
  return s; // Player 0 to act.
}

/** In the combat scenario, player 0 has played Imitate and chooses a unit in play to copy. */
function imitate(): GameState {
  let s = combat();
  const im = give(s, 0, ['copy'])[0]!;
  s = act(s, { type: 'playCard', player: 0, iid: im });
  return s;
}

/** The combat scenario after both players played an instant support (set aside until cleanup). */
function instants(): GameState {
  let s = combat();
  const strategy = give(s, 0, ['strategy'])[0]!;
  s = act(s, { type: 'playCard', player: 0, iid: strategy });
  const snipe = s.players[1].hand.find((i) => s.cards[i]!.defId === 'snipe')!;
  s = act(s, { type: 'playCard', player: 1, iid: snipe });
  return act(s, { type: 'decide', player: 1, cards: [s.combat!.attackers[1]!] });
}

/** Player 0 (with Socrates) has played Well: Socrates shows the top card of their deck. */
function socrates(): GameState {
  let s = midgame();
  s.players[0].leader = null;
  setLeader(s, 0, 'socrates');
  give(s, 0, ['knight'], 'deck');
  s.players[0].deck.unshift(s.players[0].deck.pop()!);
  const well = give(s, 0, ['well'])[0]!;
  s = act(s, { type: 'playCard', player: 0, iid: well });
  return s;
}

/** Player 0 has played Spy and must choose a card from player 1's revealed hand. */
function decision(): GameState {
  let s = midgame();
  const spy = give(s, 0, ['spy'])[0]!;
  s = act(s, { type: 'playCard', player: 0, iid: spy });
  return s;
}

/** Player 0 has played Reform: choose cards from their own hand, on the board. */
function handChoice(): GameState {
  let s = midgame();
  const reform = give(s, 0, ['reform'])[0]!;
  s = act(s, { type: 'playCard', player: 0, iid: reform });
  return s;
}

/** Player 0 has played Revival: choose a card from their discard pile, in the card picker. */
function pileChoice(): GameState {
  let s = midgame();
  give(s, 0, ['silver', 'knight', 'spy'], 'discard');
  const revival = give(s, 0, ['revival'])[0]!;
  s = act(s, { type: 'playCard', player: 0, iid: revival });
  return s;
}

export const SCENARIOS: Record<string, () => GameState> = {
  midgame,
  combat,
  imitate,
  instants,
  socrates,
  decision,
  handChoice,
  pileChoice,
};

export function loadScenario(name: keyof typeof SCENARIOS): void {
  const state = SCENARIOS[name]!();
  useGame.setState({
    client: new HotSeatClient(state),
    version: useGame.getState().version + 1,
    viewer: awaitingPlayer(state) ?? 0,
    revealed: true,
    log: [],
    seq: 0,
    lastSeen: [0, 0],
    selected: null,
    picked: [],
    hovered: null,
    combatReport: null,
  });
}

/**
 * What's moving each card in your hand, for debugging the fan and dragging: run
 * `__acgDev.hand()` in the console and copy the table.
 */
export function hand(): void {
  const handles = document.querySelectorAll<HTMLElement>(
    '[aria-label="Your hand"] [class*="dragHandle"]',
  );
  const rows = [...handles].map((handle) => {
    const slot = handle.parentElement!;
    const card = handle.firstElementChild as HTMLElement | null;
    const box = card?.getBoundingClientRect();
    const name = card?.querySelector('[class*="name"]')?.textContent ?? '?';
    return {
      card: name,
      top: Math.round(box?.top ?? 0),
      height: Math.round(box?.height ?? 0),
      slot: [
        slot.hasAttribute('data-active') ? 'active' : '',
        slot.hasAttribute('data-held') ? 'held' : '',
        getComputedStyle(slot).translate,
        getComputedStyle(slot).scale,
      ].join(' '),
      handle: `${handle.className.replace(/_\w+?_\w+/g, (c) => c.split('_')[1]!)} ${handle.getAttribute('style') ?? ''}`,
      motion: card?.style.transform ?? '',
      visibility: card
        ? getComputedStyle(card).visibility + ' ' + getComputedStyle(card).opacity
        : '',
    };
  });
  console.table(rows);
  console.log(JSON.stringify(rows));
}

declare global {
  interface Window {
    __acgDev?: { loadScenario: typeof loadScenario; store: typeof useGame; hand: typeof hand };
  }
}

window.__acgDev = { loadScenario, store: useGame, hand };
