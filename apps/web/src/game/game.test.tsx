// @vitest-environment jsdom
import { cardText } from '@acg/content';
import { CARD_LIBRARY, getCardDef, type GameState } from '@acg/engine';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('opens the log, in browsers where scrollIntoView returns a promise', () => {
    // Newer Chrome returns a promise; jsdom doesn't have the method at all.
    Element.prototype.scrollIntoView = () => Promise.resolve() as unknown as void;
    try {
      game().startGame(42);
      const p = game().viewer;
      game().dispatch({ type: 'playCard', player: p, iid: state().players[p].hand[0]! });
      renderBoard();
      fireEvent.click(screen.getByTitle('Game log'));
      const log = screen.getByRole('complementary', { name: 'Game log' });
      expect(within(log).getByText(/plays Silver/)).toBeTruthy();
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it('drops the lane preview once the previewed card is played', async () => {
    loadScenario('combat'); // player 0 attacks with Knight and Archer
    const rage = give('rage');
    game().select(rage);
    renderBoard();
    const field = screen.getByRole('region', { name: 'Battlefield' });
    const archer = within(field).getByText('Archer');
    const lanes = () =>
      within(field).getAllByText(
        /^(→ )?(Blocked|Blocked · overwhelms for \d+|\d+ damage|No damage|Prevented)$/,
      );

    // Hovering a target previews the lanes as if Rage were played on it.
    fireEvent.pointerEnter(archer);
    const previewing = () => within(field).queryAllByText('→', { exact: false });
    await waitFor(() => expect(previewing()).toHaveLength(2));

    // Playing it ends the selection, so the hover never "ends": the preview must still go, and
    // every lane must show its live outcome.
    fireEvent.click(archer);
    await waitFor(() => expect(previewing()).toHaveLength(0));
    expect(lanes()).toHaveLength(2);

    // A creature attacking afterwards gets its outcome too.
    mutate((s) => (s.combat!.priority = 0));
    const knight = give('knight');
    game().dispatch({ type: 'playCard', player: 0, iid: knight });
    await waitFor(() => expect(lanes()).toHaveLength(3));
  });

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

    // The cards are picked where they are: no banner over the board, the header says where to
    // click, and your area confirms.
    expect(screen.queryByRole('region', { name: 'Your choice' })).toBeNull();
    expect(within(field).getByText(/Click cards in your opponent's hand/)).toBeTruthy();
    const area = screen.getByRole('region', { name: 'Your area' });
    fireEvent.click(within(area).getByRole('button', { name: 'Confirm' }));
    expect(state().pending.decision).toBeNull();
    expect(state().players[1].discard.map((iid) => state().cards[iid]!.defId)).toContain(
      state().cards[target]!.defId,
    );
  });

  it('asks for a choice between options in a banner over the board, which can be hidden', () => {
    loadScenario('midgame');
    const reason = give('reason');
    game().dispatch({ type: 'playCard', player: 0, iid: reason });
    renderBoard();
    const field = screen.getByRole('region', { name: 'Battlefield' });
    const banner = () => screen.getByRole('region', { name: 'Your choice' });
    expect(within(banner()).getByText(/Reason/)).toBeTruthy();
    fireEvent.click(within(banner()).getByRole('button', { name: 'Hide' }));
    expect(screen.queryByRole('region', { name: 'Your choice' })).toBeNull();
    fireEvent.click(within(field).getByRole('button', { name: 'Show' }));
    const silvers = state().players[0].discard.length;
    // One option: clicking it answers.
    fireEvent.click(within(banner()).getByRole('button', { name: 'Gain a Silver' }));
    expect(state().pending.decision).toBeNull();
    expect(state().players[0].discard.length).toBe(silvers + 1);
  });

  it('aligns names and rules text left in a hand of 12 or more cards', () => {
    loadScenario('midgame');
    while (state().players[0].hand.length < 11) give('well');
    const { unmount } = renderBoard();
    const hand = () => screen.getByRole('group', { name: 'Your hand' });
    expect(hand().hasAttribute('data-crowded')).toBe(false);
    unmount();
    give('well');
    renderBoard();
    expect(hand().hasAttribute('data-crowded')).toBe(true);
  });

  it('shows how many cards you hold', () => {
    loadScenario('midgame');
    renderBoard();
    const area = screen.getByRole('region', { name: 'Your area' });
    expect(within(area).getByText(`${state().players[0].hand.length} in hand`)).toBeTruthy();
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
    give('knight', 'discard');
    const revival = give('revival');
    game().dispatch({ type: 'playCard', player: 0, iid: revival });
    renderBoard();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Revival: choose a non-currency card/)).toBeTruthy();
    fireEvent.click(within(dialog).getAllByRole('button', { name: /^Knight/ })[0]!);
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

  it('shows every card in a shop pile, and its discards', () => {
    // jsdom has no modal dialogs: opening one just shows it.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    loadScenario('midgame');
    renderBoard();
    fireEvent.click(screen.getByTitle(/^3-cost pile/));
    const dialog = screen.getByRole('dialog', { name: '3-cost shop pile' });
    expect(within(dialog).getByRole('region', { name: 'Discarded' }).textContent).toContain(
      'None yet.',
    );
    const all = within(dialog).getByRole('region', { name: 'All cards in this pile' });
    const pool = CARD_LIBRARY.filter((d) => d.poolCopies > 0 && d.cost === 3);
    expect(all.querySelectorAll('[data-card-style]')).toHaveLength(pool.length);
    const twice = pool.find((d) => d.poolCopies > 1)!;
    expect(within(all).getAllByText('×2')).toHaveLength(
      pool.filter((d) => d.poolCopies === 2).length,
    );
    expect(
      within(all).getByRole('img', { name: new RegExp(`^${cardText(twice.id).name}\\.`) }),
    ).toBeTruthy();
  });

  describe('dragging cards from your hand', () => {
    const realElementsFromPoint = document.elementsFromPoint;
    /** jsdom has no layout: say what lies under the pointer when a drag ends. */
    const under = (els: Element[]) => {
      document.elementsFromPoint = () => els;
    };
    beforeEach(() => under([]));
    afterEach(async () => {
      document.elementsFromPoint = realElementsFromPoint;
      // A drag swallows the click right after it, until the next task: let that pass.
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const handleOf = (name: RegExp) =>
      within(screen.getByRole('region', { name: 'Your area' }))
        .getAllByRole('button', { name })[0]!
        .closest('[class*="dragHandle"]')!;
    /** Presses on a hand card, drags it to (x, y) and releases. */
    const dragTo = (handle: Element, x: number, y: number, onDrag?: () => void) => {
      fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 300, clientY: 500 });
      fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: 450 });
      fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y });
      onDrag?.();
      fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y });
    };

    it('plays an attachment dropped on a target, highlighting targets while dragging', async () => {
      loadScenario('combat');
      mutate((s) => {
        const iid = s.nextIid++;
        s.cards[iid] = { iid, defId: 'inspiration', owner: 0 };
        s.players[0].hand.push(iid);
      });
      renderBoard();
      const archer = state().combat!.attackers[1]!;
      const card = handleOf(/^Inspiration/);
      dragTo(card, 400, 200, () => {
        // Dragging selects the card, so the battlefield marks where it can go.
        expect(game().selected).not.toBeNull();
        const target = document.querySelector(`[data-drop-target="${archer}"]`);
        expect(target).not.toBeNull();
        under([target!]);
      });
      // The click that follows the release does nothing.
      const hand = state().players[0].hand.length;
      fireEvent.click(handleOf(/^Silver/));
      // The play follows once the card is put down at the drop point.
      await waitFor(() => expect(state().combat!.attachments[archer]).toHaveLength(1));
      expect(game().selected).toBeNull();
      expect(state().players[0].hand).toHaveLength(hand - 1);
    });

    it("blocks with a unit dropped anywhere in the attacker's lane", async () => {
      loadScenario('midgame');
      renderBoard();
      const knight = state().players[0].hand.find((i) => state().cards[i]!.defId === 'knight')!;
      act(() => void game().dispatch({ type: 'playCard', player: 0, iid: knight }));
      dragTo(handleOf(/^Pikeman/), 400, 200, () => {
        // The whole lane is a target, not just the attacker in it.
        const lane = document.querySelector(`[class*="laneTarget"][data-drop-target="${knight}"]`);
        expect(lane).not.toBeNull();
        under([lane!]);
      });
      await waitFor(() => expect(state().combat!.blockers[knight]).toHaveLength(1));
    });

    it('plays a card that needs no target when dropped above your area', async () => {
      loadScenario('midgame');
      renderBoard();
      const before = state().players[0].hand.length;
      // jsdom puts your area's top edge at 0: above it is negative.
      dragTo(handleOf(/^Silver/), 400, -50);
      await waitFor(() => expect(state().players[0].hand).toHaveLength(before - 1));
    });

    it('leaves the card in your hand when dropped nowhere it can go', () => {
      loadScenario('combat');
      mutate((s) => {
        const iid = s.nextIid++;
        s.cards[iid] = { iid, defId: 'inspiration', owner: 0 };
        s.players[0].hand.push(iid);
      });
      renderBoard();
      const before = structuredClone(state().combat);
      dragTo(handleOf(/^Inspiration/), 400, -50);
      expect(state().combat).toEqual(before);
      expect(game().selected).toBeNull();
    });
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
  it('shows what Alms in your hand is worth if played now', () => {
    loadScenario('midgame'); // player 0 at shop level 4
    mutate((s) => {
      s.players[1].shopLevel = 6;
      const iid = s.nextIid++;
      s.cards[iid] = { iid, defId: 'alms', owner: 0 };
      s.players[0].hand.push(iid);
    });
    render(<Board onExit={() => {}} />);
    const hand = screen.getByRole('group', { name: 'Your hand' });
    expect(within(hand).getByRole('button', { name: /^Alms.*worth 3/ })).toBeTruthy();
  });
});
