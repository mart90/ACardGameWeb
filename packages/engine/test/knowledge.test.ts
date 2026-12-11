import { describe, expect, it } from 'vitest';
import { viewFor } from '../src';
import { act, decide, give, giveMany, newGame, playCombat, playNew } from './helpers';

// What player 0 knows about player 1's hand is players[1].knownByOpponent.

describe("knowledge of the opponent's hand", () => {
  it('starts with the starting hands, which are public', () => {
    const s = newGame();
    expect(s.players[1].knownByOpponent).toEqual(['silver', 'silver', 'silver', 'silver']);
    expect(viewFor(s, 0).players[1].knownHand).toHaveLength(4);
  });

  it('drawn cards are unknown', () => {
    let s = newGame(1, 1); // player 1 starts
    s = giveMany(s, 1, ['knight', 'well'], 'deck')[0];
    s = act(s, { type: 'endTurn', player: 1 });
    expect(s.players[1].hand).toHaveLength(6);
    expect(s.players[1].knownByOpponent).toHaveLength(4);
  });

  it('a reveal (Spy) makes the whole hand known', () => {
    let [s] = giveMany(newGame(), 1, ['knight', 'dragon']);
    s = playNew(s, 0, 'spy').state;
    expect(s.players[1].knownByOpponent.sort()).toEqual(
      ['dragon', 'knight', 'silver', 'silver', 'silver', 'silver'].sort(),
    );
    // Discarding the Knight (Spy's choice) forgets it.
    const knight = s.players[1].hand.find((i) => s.cards[i]!.defId === 'knight')!;
    s = decide(s, { cards: [knight] }).state;
    expect(s.players[1].knownByOpponent).not.toContain('knight');
  });

  it('playing a copy of a known card forgets one known copy, whichever copy it was', () => {
    // Player 1 (to move) has one known Knight and one unknown Knight in hand.
    const [t1, known] = give(newGame(1, 1), 1, 'knight');
    t1.players[1].knownByOpponent.push('knight');
    const [t2, unknown] = give(t1, 1, 'knight');
    const t = act(t2, { type: 'playCard', player: 1, iid: unknown });
    // Player 0 can't tell which Knight was played, so no Knight is known any more...
    expect(t.players[1].knownByOpponent).not.toContain('knight');
    // ...even though the "known" copy is still in hand.
    expect(t.players[1].hand).toContain(known);
  });

  it('cards returning to hand from a public zone become known (Revival, Rout)', () => {
    // Revival: player 1 takes a card from their discard pile.
    let t = newGame(1, 1);
    const [t1, ids] = giveMany(t, 1, ['dragon'], 'discard');
    t = playNew(t1, 1, 'revival').state;
    t = decide(t, { cards: ids }).state;
    expect(t.players[1].knownByOpponent).toContain('dragon');

    // Rout: player 1's attacker returns to their hand.
    const { state: c } = playCombat(newGame(1, 1), [
      { p: 1, card: 'knight', as: 'k' },
      { p: 0, card: 'rout', decide: { cards: ['k'] } },
    ]);
    expect(c.players[1].knownByOpponent).toContain('knight');
  });

  it('known cards leave knowledge when discarded (Plunder)', () => {
    let s = newGame();
    // Player 1's hand is four known Silvers; Plunder makes them discard one.
    s = playNew(s, 0, 'plunder').state;
    s = decide(s, { cards: [s.players[1].hand[0]!] }).state; // no units to discard: no more choice
    expect(s.players[1].hand).toHaveLength(3);
    expect(s.players[1].knownByOpponent).toHaveLength(3);
  });

  it('never knows more copies than the hand holds', () => {
    let s = newGame();
    for (const iid of [...s.players[0].hand]) s = act(s, { type: 'playCard', player: 0, iid });
    expect(s.players[0].knownByOpponent).toEqual([]);
  });
});
