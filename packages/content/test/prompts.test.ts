import type { GameEvent, GameState } from '@acg/engine';
import {
  applyAction,
  awaitingPlayer,
  CARD_LIBRARY,
  createGame,
  getLegalActions,
  nextInt,
  seedRng,
} from '@acg/engine';
import { describe, expect, it } from 'vitest';
import { describeEvent, optionLabel, PROMPTS } from '../src';

/** Random games where both players hold random cards from the whole library. */
function* randomGames(games: number): Generator<{ state: GameState; events: GameEvent[] }> {
  for (let seed = 1; seed <= games; seed++) {
    let s = createGame({ seed }).state;
    let rng = seedRng(seed * 31337);
    const pick = () => {
      const [i, next] = nextInt(rng, CARD_LIBRARY.length);
      rng = next;
      return CARD_LIBRARY[i]!.id;
    };
    for (const p of [0, 1] as const) {
      for (let i = 0; i < 14; i++) {
        const iid = s.nextIid++;
        s.cards[iid] = { iid, defId: pick(), owner: p };
        (i < 10 ? s.players[p].hand : s.players[p].deck).push(iid);
      }
    }
    for (let step = 0; step < 300 && s.status.kind === 'playing'; step++) {
      const actions = getLegalActions(s, awaitingPlayer(s)!).filter((a) => a.type !== 'concede');
      const [i, next] = nextInt(rng, actions.length);
      rng = next;
      const r = applyAction(s, actions[i]!);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
      yield { state: s, events: r.events };
    }
  }
}

describe('prompts, options and log text', () => {
  const prompts = new Set<string>();
  const options = new Set<string>();
  const eventTypes = new Set<string>();

  for (const { state, events } of randomGames(40)) {
    const d = state.pending.decision;
    if (d) {
      prompts.add(d.prompt);
      for (const o of d.options) options.add(`${d.prompt}|${o}`);
    }
    for (const e of events) {
      eventTypes.add(e.type);
      // Must never throw, for any event the engine produces.
      describeEvent(e, {
        playerName: (p) => `P${p}`,
        defIdOf: (iid) => state.cards[iid]?.defId,
      });
    }
  }

  it('every prompt the engine asked has text', () => {
    expect(prompts.size).toBeGreaterThan(20);
    expect([...prompts].filter((p) => !PROMPTS[p])).toEqual([]);
  });

  it('every option the engine offered has a readable label', () => {
    const raw = [...options].filter((key) => {
      const [prompt, option] = key.split('|') as [string, string];
      return optionLabel(prompt, option) === option;
    });
    expect(raw).toEqual([]);
  });

  it('describes the main events', () => {
    expect([...eventTypes]).toEqual(
      expect.arrayContaining(['cardPlayed', 'combatStarted', 'laneResolved', 'cardBought']),
    );
  });
});
