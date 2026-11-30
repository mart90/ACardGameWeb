// @vitest-environment jsdom
import { cardText } from '@acg/content';
import { getCardDef, type GameState } from '@acg/engine';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { Board } from './components/Board';
import type { HotSeatClient } from './client';
import { loadScenario } from './dev';
import { useGame } from './store';

const game = () => useGame.getState();
/** The hot-seat client these tests play with. */
const hotSeat = () => game().client as HotSeatClient;
const state = (): GameState => hotSeat().state;

/** Test-only: change the hot-seat game state directly, then refresh the store. */
function mutate(fn: (s: GameState) => void) {
  const s = structuredClone(state());
  fn(s);
  hotSeat().state = s;
  useGame.setState({ version: game().version + 1 });
}

beforeEach(() => {
  localStorage.clear();
  useGame.setState({ client: null, toasts: [], combatReport: null, floating: [] });
  game().updateSettings({ passDevice: false, muted: true, names: ['Ann', 'Bob'] });
});
afterEach(cleanup);

describe('hot-seat store', () => {
  it('hides a new game behind the pass screen when it is on', () => {
    game().updateSettings({ passDevice: true });
    game().startGame(42);
    expect(game().revealed).toBe(false);
    game().confirmReveal();
    expect(game().revealed).toBe(true);
  });

  it('follows the player the game is waiting for, behind the pass screen', () => {
    game().updateSettings({ passDevice: true });
    game().startGame(42);
    game().confirmReveal();
    const first = game().viewer;
    expect(game().dispatch({ type: 'endTurn', player: first })).toBe(true);
    expect(game().viewer).toBe(first === 0 ? 1 : 0);
    expect(game().revealed).toBe(false);
  });

  it('rejects illegal moves with a message instead of changing the game', () => {
    game().startGame(42);
    const other = game().viewer === 0 ? 1 : 0;
    expect(game().dispatch({ type: 'endTurn', player: other })).toBe(false);
    expect(game().toasts.at(-1)?.text).toMatch(/not your move/);
  });

  it('writes a readable log, redacted per player', () => {
    game().startGame(42);
    const p = game().viewer;
    for (const iid of [...state().players[p].hand])
      game().dispatch({ type: 'playCard', player: p, iid });
    game().dispatch({ type: 'endTurn', player: p });
    const draw = game().log.find((e) => e.text[p]?.includes('draws'));
    expect(draw?.text).toEqual([
      `${['Ann', 'Bob'][p]} draws 2 cards.`,
      `${['Ann', 'Bob'][p]} draws 2 cards.`,
    ]);
    expect(game().log.some((e) => e.text[0]?.includes('plays Silver'))).toBe(true);
  });

  it('moves the preferred refresh pile up with an upgrade only if it was the highest', () => {
    loadScenario('midgame'); // player 0, shop level 4
    mutate((s) => (s.players[0].currency = 20));
    game().dispatch({ type: 'upgradeShop', player: 0 });
    expect(game().preferredTier[0]).toBe(2); // was 2, not the highest: stays
    game().setPreferredTier(0, 5);
    game().dispatch({ type: 'upgradeShop', player: 0 });
    expect(game().preferredTier[0]).toBe(6);
  });

  it('reports combat including damage from effects (Archer)', () => {
    loadScenario('combat');
    game().dispatch({ type: 'pass', player: 0 });
    game().dispatch({ type: 'pass', player: 1 });
    const report = game().combatReport!;
    expect(report.outcomes.map((o) => o.blocked)).toEqual([true, true]);
    expect(report.damage).toBe(1);
  });

  it('saves the game and can resume it', () => {
    game().startGame(7);
    const p = game().viewer;
    game().dispatch({ type: 'playCard', player: p, iid: state().players[p].hand[0]! });
    const saved = JSON.stringify(state());
    game().leaveGame();
    expect(game().hasSavedGame()).toBe(true);
    expect(game().resumeGame()).toBe(true);
    expect(JSON.stringify(state())).toBe(saved);
  });
});

describe('board', () => {
  const renderBoard = () => render(<Board onExit={() => {}} />);

  it('shows combat lanes with their outcomes, and Pass as the main action', () => {
    loadScenario('combat');
    renderBoard();
    const field = screen.getByRole('region', { name: 'Battlefield' });
    expect(within(field).getAllByText('Blocked')).toHaveLength(2);
    expect(within(field).getByText('Inspiration')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pass' })).toBeTruthy();
  });

  /** Test-only: put a new card into player 0's hand (or another zone) and return its id. */
  const give = (defId: string, zone: 'hand' | 'discard' = 'hand') => {
    let iid = 0;
    mutate((s) => {
      iid = s.nextIid++;
      s.cards[iid] = { iid, defId, owner: 0 };
      s.players[0][zone].push(iid);
    });
    return iid;
  };

  it("answers decisions on the board: Spy picks from the opponent's revealed hand", () => {
    loadScenario('decision');
    renderBoard();
    expect(screen.queryByRole('dialog')).toBeNull();
    const field = screen.getByRole('region', { name: 'Battlefield' });
    expect(within(field).getByText(/Spy: here is your opponent's hand/)).toBeTruthy();
    const target = state().players[1].hand.find(
      (iid) => getCardDef(state().cards[iid]!.defId).type !== 'currency',
    )!;
    const name = cardText(state().cards[target]!.defId).name;
    const theirHand = screen.getByRole('group', { name: "Bob's hand" });
    fireEvent.click(within(theirHand).getAllByRole('button', { name: new RegExp(`^${name}`) })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(state().pending.decision).toBeNull();
    expect(state().players[1].discard.map((iid) => state().cards[iid]!.defId)).toContain(
      state().cards[target]!.defId,
    );
  });

  it('answers a one-card choice from your hand with a single click', () => {
    loadScenario('midgame');
    const trade = give('trade');
    game().dispatch({ type: 'playCard', player: 0, iid: trade });
    renderBoard();
    expect(screen.queryByRole('dialog')).toBeNull();
    const victim = state().players[0].hand[0]!;
    const hand = screen.getByRole('group', { name: 'Your hand' });
    const name = cardText(state().cards[victim]!.defId).name;
    fireEvent.click(within(hand).getAllByRole('button', { name: new RegExp(`^${name}`) })[0]!);
    expect(state().pending.decision).toBeNull();
    expect(state().players[0].hand).not.toContain(victim);
    expect(state().players[0].discard).toContain(victim);
  });

  it('opens the card picker for choices from a pile', () => {
    loadScenario('midgame');
    give('silver', 'discard');
    const recall = give('recall');
    game().dispatch({ type: 'playCard', player: 0, iid: recall });
    renderBoard();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Recall: choose a card from your discard pile/)).toBeTruthy();
    fireEvent.click(within(dialog).getAllByRole('button', { name: /^Silver/ })[0]!);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(state().pending.decision).toBeNull();
  });

  it('targets: selecting an attachment highlights creatures, clicking one plays it', () => {
    loadScenario('combat');
    mutate((s) => {
      const iid = s.nextIid++;
      s.cards[iid] = { iid, defId: 'inspiration', owner: 0 };
      s.players[0].hand.push(iid);
    });
    renderBoard();
    const hand = screen.getByRole('region', { name: 'Your area' });
    fireEvent.click(within(hand).getByRole('button', { name: /^Inspiration/ }));
    expect(game().selected).not.toBeNull();
    const field = screen.getByRole('region', { name: 'Battlefield' });
    fireEvent.click(within(field).getByRole('button', { name: /^Archer/ }));
    const archer = state().combat!.attackers[1]!;
    expect(state().combat!.attachments[archer]).toHaveLength(1);
  });

  it('explains why a card cannot be played', async () => {
    loadScenario('combat');
    renderBoard();
    const hand = screen.getByRole('region', { name: 'Your area' });
    fireEvent.click(within(hand).getByRole('button', { name: /^Reason/ }));
    await waitFor(() => expect(game().toasts.at(-1)?.text).toMatch(/during combat/));
  });
});

describe('opponent area', () => {
  it("shows the cards you know are in your opponent's hand face up, the rest face down", () => {
    loadScenario('midgame'); // player 1's four starting Silvers are known, six cards are not
    render(<Board onExit={() => {}} />);
    const hand = screen.getByRole('group', { name: "Bob's hand" });
    expect(within(hand).getAllByRole('img', { name: /^Silver/ })).toHaveLength(4);
    expect(within(hand).getAllByLabelText('Face-down card')).toHaveLength(6);
    expect(screen.getByText('10 in hand · 4 known')).toBeTruthy();
  });

  it('hides a known card again when a same-named card leaves the hand', () => {
    loadScenario('midgame');
    // Pass the turn to player 1, who plays a Silver: one known Silver is forgotten.
    game().dispatch({ type: 'endTurn', player: 0 });
    const silver = state().players[1].hand.find((i) => state().cards[i]!.defId === 'silver')!;
    game().dispatch({ type: 'playCard', player: 1, iid: silver });
    expect(hotSeat().snapshot(0).view.players[1].knownHand).toEqual(['silver', 'silver', 'silver']);
  });
});

describe('app shell', () => {
  it('hides the nav bar during a game', () => {
    window.location.hash = '#/play';
    render(<App />);
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeTruthy();
    cleanup();
    loadScenario('midgame');
    render(<App />);
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  });
});

describe('game menu', () => {
  it('opens from the cog or Esc, and toggles settings', () => {
    loadScenario('midgame');
    render(<Board onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    const menu = screen.getByRole('menu');
    fireEvent.click(within(menu).getByRole('menuitemcheckbox', { name: /Pass screen/ }));
    expect(game().settings.passDevice).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('Esc cancels targeting before it opens the menu', () => {
    loadScenario('combat');
    useGame.setState({ selected: 123 });
    render(<Board onExit={() => {}} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(game().selected).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('variable currency', () => {
  it('shows what Cobalt in your hand is worth if played now', () => {
    loadScenario('midgame'); // player 0 at shop level 4
    mutate((s) => {
      s.players[1].shopLevel = 6;
      const iid = s.nextIid++;
      s.cards[iid] = { iid, defId: 'cobalt', owner: 0 };
      s.players[0].hand.push(iid);
    });
    render(<Board onExit={() => {}} />);
    const hand = screen.getByRole('group', { name: 'Your hand' });
    expect(within(hand).getByRole('button', { name: /^Cobalt.*worth 3/ })).toBeTruthy();
  });
});
