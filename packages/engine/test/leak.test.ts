import { describe, expect, it } from 'vitest';
import type { Action, GameEvent, GameState, InstanceId, PlayerId, RngState } from '../src';
import {
  applyAction,
  awaitingPlayer,
  CARD_LIBRARY,
  createGame,
  eventsFor,
  getLegalActions,
  nextInt,
  seedRng,
  viewFor,
} from '../src';
import { giveMany } from './helpers';

/*
 * Online play sends each player only their view, their redacted events and their legal actions.
 * These tests play random games and check that none of that ever names a card the player can't
 * see. An instance id is as good as a name here: ids are handed out in card-library order, so an
 * id alone can tell which card it is.
 */

/** Cards hidden from `viewer`: the opponent's hand, both decks and the shop piles. */
function hiddenFrom(s: GameState, viewer: PlayerId): Set<InstanceId> {
  const opponent = viewer === 0 ? 1 : 0;
  const hidden = new Set<InstanceId>([
    ...s.players[opponent].hand,
    ...s.players[0].deck,
    ...s.players[1].deck,
    ...Object.values(s.shopPiles).flat(),
  ]);
  // A decision can show the decider hidden cards (Spy: their hand; Market: the top of a pile).
  const d = s.pending.decision;
  if (d?.player === viewer) for (const iid of [...d.cards, ...d.revealed]) hidden.delete(iid);
  return hidden;
}

/** Every card an event refers to. Exhaustive, so a new event type has to be listed here. */
function cardsIn(e: GameEvent): InstanceId[] {
  switch (e.type) {
    case 'cardsDrawn':
    case 'cardsRevealed':
      return e.iids ?? [];
    case 'cardPlayed':
      return e.target === undefined ? [e.iid] : [e.iid, e.target];
    case 'cardMoved':
    case 'cardGained':
    case 'cardBought':
    case 'cardExiled':
    case 'creatureAttacking':
    case 'supportInPlay':
    case 'leftBattlefield':
      return [e.iid];
    case 'creatureModified':
      return [e.iid, e.source];
    case 'decisionRequested':
    case 'turnEffect':
      return [e.source];
    case 'lifeChanged':
      return e.source === undefined ? [] : [e.source];
    case 'blockDeclared':
      return [e.blocker, e.attacker];
    case 'enteredAsCopy':
      return [e.iid, e.of];
    case 'supportAttached':
      return [e.support, e.creature];
    case 'laneResolved':
      return [e.outcome.attacker, ...e.outcome.blockers];
    case 'cardsDiscarded':
      return e.iids;
    case 'topCardLooked':
      return e.iid === null ? [] : [e.iid];
    case 'shopRefreshed':
      return [...e.discarded, ...e.dealt];
    case 'gameStarted':
    case 'turnStarted':
    case 'turnEnded':
    case 'deckReshuffled':
    case 'combatStarted':
    case 'passed':
    case 'timedOut':
    case 'combatEnded':
    case 'currencyChanged':
    case 'shopPileReshuffled':
    case 'shopUpgraded':
    case 'worshipped':
    case 'gameEnded':
      return [];
    default: {
      const unlisted: never = e;
      throw new Error(`List the cards of event ${JSON.stringify(unlisted)}`);
    }
  }
}

/** Cards a step openly moved into or out of a zone `viewer` can see. */
function shownDuring(events: GameEvent[], viewer: PlayerId): Set<InstanceId> {
  const isPublic = (zone: string, owner: PlayerId | null) =>
    zone !== 'deck' && zone !== 'shopPile' && (zone !== 'hand' || owner === viewer);
  const shown = new Set<InstanceId>();
  for (const e of events) {
    if (e.type === 'cardMoved' && (isPublic(e.from, e.player) || isPublic(e.to, e.player))) {
      shown.add(e.iid);
    }
    if (e.type === 'cardsDiscarded') for (const iid of e.iids) shown.add(iid);
    // A played card is shown to both players, even if it's shuffled away in the same step (an
    // instant support in the discard pile, reshuffled by its own draw).
    if (e.type === 'cardPlayed') shown.add(e.iid);
    // Socrates: the top card is shown to its owner, and to both players if it's revealed.
    if (e.type === 'topCardLooked' && e.iid !== null && (e.revealed || e.player === viewer)) {
      shown.add(e.iid);
    }
  }
  return shown;
}

/** Every card a legal action refers to. */
function cardsInAction(a: Action): InstanceId[] {
  const ids: InstanceId[] = [];
  if ('iid' in a) ids.push(a.iid);
  if ('target' in a && a.target !== undefined) ids.push(a.target);
  if ('cards' in a && a.cards) ids.push(...a.cards);
  return ids;
}

function expectNothingHidden(
  label: string,
  ids: Iterable<InstanceId>,
  hidden: Set<InstanceId>,
  s: GameState,
): void {
  const leaked = [...ids].filter((iid) => hidden.has(iid));
  expect(
    leaked.map((iid) => s.cards[iid]?.defId),
    label,
  ).toEqual([]);
}

/** Checks everything that would be sent to each player after one step. */
function checkStep(before: GameState, after: GameState, events: GameEvent[], where: string): void {
  for (const viewer of [0, 1] as const) {
    const hiddenNow = hiddenFrom(after, viewer);
    const view = viewFor(after, viewer);
    expectNothingHidden(
      `${where}: view for ${viewer}`,
      Object.keys(view.cards).map(Number),
      hiddenNow,
      after,
    );
    expect(view.players[viewer === 0 ? 1 : 0].hand).toBeNull();

    const legal = getLegalActions(after, viewer);
    expectNothingHidden(
      `${where}: legal actions for ${viewer}`,
      legal.flatMap(cardsInAction),
      hiddenNow,
      after,
    );

    // An event may name a card that was hidden before the step and is visible after it (a card
    // played from hand), the other way round (a card bought from the shop), or one the step
    // openly moved through a public zone (discarded, then shuffled into the deck), but not one
    // that was hidden all along (a card the opponent drew).
    const hiddenBefore = hiddenFrom(before, viewer);
    const shown = shownDuring(events, viewer);
    const hiddenThroughout = new Set(
      [...hiddenBefore].filter((iid) => hiddenNow.has(iid) && !shown.has(iid)),
    );
    expectNothingHidden(
      `${where}: events for ${viewer}`,
      eventsFor(events, viewer).flatMap(cardsIn),
      hiddenThroughout,
      after,
    );
  }
}

function playRandomly(start: GameState, seed: number, maxSteps: number): void {
  let s = start;
  let rng: RngState = seedRng(seed * 6007);
  for (let step = 0; step < maxSteps && s.status.kind === 'playing'; step++) {
    const p = awaitingPlayer(s)!;
    const options = getLegalActions(s, p).filter((a) => a.type !== 'concede');
    const [i, next] = nextInt(rng, options.length);
    rng = next;
    const result = applyAction(s, options[i]!);
    if (!result.ok) throw new Error(`seed ${seed} step ${step}: ${result.error}`);
    checkStep(s, result.state, result.events, `seed ${seed} step ${step}`);
    s = result.state;
  }
}

describe('no hidden information reaches a player', () => {
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('normal game, seed %i', (seed) => {
    const { state, events } = createGame({ seed });
    checkStep(state, state, events, `seed ${seed} setup`);
    playRandomly(state, seed, 500);
  });

  // Random cards from the whole library in hand and deck, so every card's ability is exercised.
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('every-card game, seed %i', (seed) => {
    let s = createGame({ seed }).state;
    let rng = seedRng(seed * 15485863);
    const pick = () => {
      const [i, next] = nextInt(rng, CARD_LIBRARY.length);
      rng = next;
      return CARD_LIBRARY[i]!.id;
    };
    for (const p of [0, 1] as const) {
      s = giveMany(s, p, Array.from({ length: 10 }, pick), 'hand')[0];
      s = giveMany(s, p, Array.from({ length: 12 }, pick), 'deck')[0];
    }
    playRandomly(s, seed, 400);
  });
});
