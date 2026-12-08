import { expect } from 'vitest';
import type { Action, GameEvent, GameState, PlayerId, PlayerState } from '../src';
import { applyAction, createGame, getCardDef, TIERS } from '../src';

export function newGame(seed = 1, startingPlayer: PlayerId = 0): GameState {
  return createGame({ seed, startingPlayer }).state;
}

/** Applies an action that must be legal. Returns the new state and its events. */
export function run(s: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const r = applyAction(s, action);
  if (!r.ok) throw new Error(`Expected ${action.type} to be legal: ${r.error}`);
  return { state: r.state, events: r.events };
}

export function act(s: GameState, action: Action): GameState {
  return run(s, action).state;
}

export function rejected(s: GameState, action: Action): string {
  const r = applyAction(s, action);
  if (r.ok) throw new Error(`Expected ${action.type} to be rejected`);
  return r.error;
}

type Zone = 'hand' | 'deck' | 'discard' | 'played' | 'shop' | 'battlefield';

/** Test-only: puts a new card instance into a zone. Returns the new state and the card's id. */
export function give(
  s: GameState,
  p: PlayerId,
  defId: string,
  zone: Zone = 'hand',
): [GameState, number] {
  const next = JSON.parse(JSON.stringify(s)) as GameState;
  const iid = next.nextIid++;
  next.cards[iid] = { iid, defId, owner: zone === 'shop' ? null : p };
  next.players[p][zone].push(iid);
  return [next, iid];
}

/** Test-only: puts several new cards into a zone. Returns the state and their ids, in order. */
export function giveMany(
  s: GameState,
  p: PlayerId,
  defIds: string[],
  zone: Zone = 'hand',
): [GameState, number[]] {
  const ids: number[] = [];
  for (const defId of defIds) {
    let iid: number;
    [s, iid] = give(s, p, defId, zone);
    ids.push(iid);
  }
  return [s, ids];
}

/** Test-only: makes a card the player's leader directly. */
export function setLeader(s: GameState, p: PlayerId, defId: string): [GameState, number] {
  const next = JSON.parse(JSON.stringify(s)) as GameState;
  const iid = next.nextIid++;
  next.cards[iid] = { iid, defId, owner: p, enteredAt: next.seq++ };
  next.players[p].leader = iid;
  return [next, iid];
}

/** Test-only: gives `p` a card and plays it (no target). Returns state, card id and events. */
export function playNew(
  s: GameState,
  p: PlayerId,
  defId: string,
): { state: GameState; iid: number; events: GameEvent[] } {
  const [s1, iid] = give(s, p, defId);
  const r = run(s1, { type: 'playCard', player: p, iid });
  return { state: r.state, iid, events: r.events };
}

export function defsOf(s: GameState, ids: number[]): string[] {
  return ids.map((iid) => s.cards[iid]!.defId);
}

/** Test-only: overwrite fields on a player. */
export function withPlayer(s: GameState, p: PlayerId, patch: Partial<PlayerState>): GameState {
  const next = JSON.parse(JSON.stringify(s)) as GameState;
  Object.assign(next.players[p], patch);
  return next;
}

export function handDefs(s: GameState, p: PlayerId): string[] {
  return s.players[p].hand.map((iid) => s.cards[iid]!.defId);
}

/** Every card instance must be in exactly one zone, and no zone may reference a missing card. */
export function expectCardsConserved(s: GameState): void {
  const seen = new Map<number, number>();
  const count = (ids: Iterable<number>) => {
    for (const id of ids) seen.set(id, (seen.get(id) ?? 0) + 1);
  };
  for (const ps of s.players) {
    count(ps.hand);
    count(ps.deck);
    count(ps.discard);
    count(ps.played);
    count(ps.shop);
    count(ps.battlefield);
    if (ps.leader !== null) count([ps.leader]);
  }
  for (const tier of TIERS) {
    count(s.shopPiles[tier]);
    count(s.shopDiscards[tier]);
  }
  count(s.exile);
  if (s.combat) count(s.combat.setAside);

  const all = Object.keys(s.cards).map(Number);
  const duplicated = [...seen].filter(([, n]) => n !== 1).map(([id]) => id);
  const missing = all.filter((id) => !seen.has(id));
  const dangling = [...seen.keys()].filter((id) => !s.cards[id]);
  expect({ duplicated, missing, dangling }).toEqual({ duplicated: [], missing: [], dangling: [] });
}

/**
 * Battlefields are empty outside combat. During combat, every attacker, blocker and attachment
 * is on its owner's battlefield, and every battlefield card is accounted for.
 */
export function expectCombatConsistent(s: GameState): void {
  const c = s.combat;
  if (!c) {
    expect(s.players[0].battlefield).toEqual([]);
    expect(s.players[1].battlefield).toEqual([]);
    return;
  }
  const onField = (iid: number) =>
    s.players[s.cards[iid]!.owner!].battlefield.includes(iid) ? iid : `missing ${iid}`;
  const referenced = new Set<number>();
  for (const a of c.attackers) {
    expect(onField(a)).toBe(a);
    expect(s.cards[a]!.owner).toBe(c.attacker);
    referenced.add(a);
    for (const b of c.blockers[a] ?? []) {
      expect(onField(b)).toBe(b);
      expect(s.cards[b]!.owner).toBe(c.defender);
      referenced.add(b);
    }
  }
  expect(Object.keys(c.blockers).map(Number).sort()).toEqual([...c.attackers].sort());
  for (const [host, list] of Object.entries(c.attachments)) {
    expect(onField(Number(host))).toBe(Number(host));
    for (const a of list) {
      expect(onField(a)).toBe(a);
      referenced.add(a);
    }
  }
  // Anything else on a battlefield must be a non-attached (global) support.
  for (const ps of s.players) {
    for (const iid of ps.battlefield) {
      if (!referenced.has(iid)) {
        const def = getCardDef(s.cards[iid]!.defId);
        expect(def.type === 'support' && def.supportKind !== 'attached', `stray ${iid}`).toBe(true);
      }
    }
  }
}

/**
 * The least eventful answer to the pending decision: the minimum number of cards, or "no" /
 * the first options.
 */
export function minimalChoice(s: GameState): Action {
  const d = s.pending.decision!;
  if (d.kind === 'cards')
    return { type: 'decide', player: d.player, cards: d.cards.slice(0, d.min) };
  const options =
    d.options.includes('no') && d.min <= 1 ? ['no'] : d.options.slice(0, Math.max(d.min, 0));
  return { type: 'decide', player: d.player, options };
}

/** Answers decisions with `minimalChoice` until none is pending. */
export function settle(s: GameState, events: GameEvent[] = []): GameState {
  while (s.pending.decision && s.status.kind === 'playing') {
    const r = run(s, minimalChoice(s));
    s = r.state;
    events.push(...r.events);
  }
  return s;
}

/** Answers the pending decision. */
export function decide(
  s: GameState,
  choice: { cards?: number[]; options?: string[] },
): { state: GameState; events: GameEvent[] } {
  return run(s, { type: 'decide', player: s.pending.decision!.player, ...choice });
}

type ScriptStep = {
  p: PlayerId;
  card: string;
  /** Index into the attackers list (for blockers), or a key from `named` (for attachments). */
  target?: number | string;
  /** Remember this card's id under a name, for later targets and assertions. */
  as?: string;
  /** Answer to the decision this play asks for (default: `minimalChoice`). */
  decide?: { cards?: (number | string)[]; options?: string[] };
};

/**
 * Plays a combat script: gives each card to its player and plays it, inserting passes whenever
 * the other player has priority, and answering any decisions. Returns the state and the ids of
 * named cards.
 */
export function playCombat(
  s: GameState,
  steps: ScriptStep[],
): { state: GameState; named: Record<string, number> } {
  const named: Record<string, number> = {};
  const resolve = (ref: number | string) => (typeof ref === 'string' ? named[ref]! : ref);
  for (const step of steps) {
    let iid: number;
    [s, iid] = give(s, step.p, step.card);
    if (step.as) named[step.as] = iid;
    if (s.combat && s.combat.priority !== step.p)
      s = act(s, { type: 'pass', player: s.combat.priority });
    let target: number | undefined;
    if (typeof step.target === 'number') target = s.combat!.attackers[step.target];
    else if (typeof step.target === 'string') target = named[step.target];
    s = act(
      s,
      target === undefined
        ? { type: 'playCard', player: step.p, iid }
        : { type: 'playCard', player: step.p, iid, target },
    );
    if (step.decide && s.pending.decision) {
      s = decide(s, {
        ...(step.decide.cards ? { cards: step.decide.cards.map(resolve) } : {}),
        ...(step.decide.options ? { options: step.decide.options } : {}),
      }).state;
    }
    s = settle(s);
  }
  return { state: s, named };
}

/**
 * Both players pass until combat resolves, answering any decisions (e.g. Julius Caesar) with
 * `minimalChoice`. Returns the state and all events produced.
 */
export function resolveCombat(s: GameState): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  while (s.combat && s.status.kind === 'playing') {
    if (s.pending.decision) {
      s = settle(s, events);
      continue;
    }
    const r = run(s, { type: 'pass', player: s.combat.priority });
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}
