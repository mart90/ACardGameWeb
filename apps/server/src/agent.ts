/*
 * The game as text, for an AI player. Built only from what a seat may see (its view, legal
 * actions, its own log lines and lane previews), so it can't contain more than the human
 * player's screen shows. It adds conveniences computed from that same information (lane outcomes
 * for each block, what a currency card is worth right now), and numbers the choices.
 */
import { cardText, optionLabel, promptText, typeLine } from '@acg/content';
import {
  DEFAULT_RULES,
  getCardDef,
  TIERS,
  type Action,
  type GameView,
  type InstanceId,
  type LaneOutcome,
  type PlayerId,
} from '@acg/engine';

export interface AgentInput {
  view: GameView;
  legal: Action[];
  version: number;
  names: [string, string];
  /** Log lines (for this seat) since the version the agent last saw. */
  log: string[];
  /** Lane outcomes after a play on a target, if the server can preview it. */
  previewLanes(action: Action): LaneOutcome[] | null;
}

export type AgentStatus = 'your-move' | 'waiting' | 'finished';

export interface AgentState {
  version: number;
  status: AgentStatus;
  /** The full description, including the numbered choices. */
  text: string;
  /** The numbered choices (1-based in `text`; index 0 here is choice 1). */
  choices: string[];
  /** For a decision: how many choices to pick. Otherwise pick exactly one. */
  pick: { min: number; max: number } | null;
}

/** The choices the agent can make right now, in a stable order, as actions to submit. */
export function agentChoices(view: GameView, legal: Action[]): Action[] | { decision: true } {
  if (view.decision && view.decision.player === view.viewer) return { decision: true };
  // Conceding is left to the human: an AI shouldn't end the experiment's games by itself.
  return legal.filter((a) => a.type !== 'concede');
}

/**
 * Turns the agent's numbered answer into an action. `choice` is one number, or for a decision a
 * list of numbers. Returns an error message for an invalid answer.
 */
export function actionForChoice(
  view: GameView,
  legal: Action[],
  choice: number | number[],
): Action | string {
  const picks = Array.isArray(choice) ? choice : [choice];
  if (picks.some((n) => !Number.isInteger(n))) return 'Choices are whole numbers';
  const choices = agentChoices(view, legal);
  if ('decision' in choices) {
    const d = view.decision!;
    const pool: (InstanceId | string)[] = d.kind === 'cards' ? (d.cards ?? []) : d.options;
    if (picks.some((n) => n < 1 || n > pool.length))
      return `Choose numbers from 1 to ${pool.length}`;
    if (new Set(picks).size !== picks.length) return 'Each choice can be picked once';
    if (picks.length < d.min || picks.length > d.max) {
      return d.min === d.max ? `Choose exactly ${d.min}` : `Choose ${d.min} to ${d.max}`;
    }
    const chosen = picks.map((n) => pool[n - 1]!);
    return d.kind === 'cards'
      ? { type: 'decide', player: view.viewer, cards: chosen as InstanceId[] }
      : { type: 'decide', player: view.viewer, options: chosen as string[] };
  }
  if (picks.length !== 1) return 'Choose one number';
  const action = choices[picks[0]! - 1];
  if (!action) return choices.length === 0 ? "It isn't your move" : `Choose 1 to ${choices.length}`;
  return action;
}

export function renderAgentState(input: AgentInput): AgentState {
  const { view, names } = input;
  const me = view.viewer;
  const them: PlayerId = me === 0 ? 1 : 0;
  const mine = view.players[me];
  const theirs = view.players[them];
  const finished = view.status.kind === 'finished';
  const choicesOrDecision = agentChoices(view, input.legal);
  const decision = 'decision' in choicesOrDecision ? view.decision : null;
  const actions = 'decision' in choicesOrDecision ? [] : choicesOrDecision;
  const status: AgentStatus = finished
    ? 'finished'
    : decision || actions.length > 0
      ? 'your-move'
      : 'waiting';

  // Card descriptions -------------------------------------------------------------------------
  const defIdOf = (iid: InstanceId) => view.cards[iid]?.defId;
  const nameOf = (iid: InstanceId) => {
    const defId = defIdOf(iid);
    return defId ? cardText(defId).name : 'a hidden card';
  };
  const statsOf = (iid: InstanceId): string => {
    const defId = defIdOf(iid);
    if (!defId) return '';
    const def = getCardDef(defId);
    const live = view.derived.creatures[iid];
    if (live) return `${live.power}/${live.defense}`;
    return def.type === 'creature' ? `${def.power ?? 0}/${def.defense ?? 0}` : '';
  };
  /** "Name (type, cost 3, 2/2): rules text" */
  const describe = (iid: InstanceId, opts: { cost?: boolean; text?: boolean } = {}) => {
    const defId = defIdOf(iid);
    if (!defId) return 'a hidden card';
    const def = getCardDef(defId);
    const { name, text } = cardText(defId);
    const facts = [typeLine(def)];
    const cost = view.derived.costs[iid] ?? def.cost;
    if (opts.cost !== false && cost !== null && cost !== undefined) facts.push(`cost ${cost}`);
    const stats = statsOf(iid);
    if (stats) facts.push(stats);
    if (def.type === 'currency') {
      facts.push(`worth ${view.derived.currencyValues[iid] ?? def.value ?? 0}`);
    }
    const card = view.cards[iid];
    if (card?.counters) facts.push(`${card.counters} counters`);
    // Imitate in play as a copy of this unit.
    if (card?.printedId) facts.push(`really ${cardText(card.printedId).name}`);
    const rules = opts.text !== false && text ? `: ${text}` : '';
    return `${name} (${facts.join(', ')})${rules}`;
  };
  const list = (ids: InstanceId[], opts?: { cost?: boolean; text?: boolean }) =>
    ids.length === 0 ? ['  (none)'] : ids.map((iid) => `  - ${describe(iid, opts)}`);
  /** Names with counts: "Silver ×3, Knight". */
  const tallyNames = (names: string[]) => {
    if (names.length === 0) return '(empty)';
    const counts = new Map<string, number>();
    for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
    return [...counts].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ');
  };
  const tally = (ids: InstanceId[]) => tallyNames(ids.map(nameOf));
  /** Cards by card id (a turn's buys, a finished turn's plays). */
  const tallyIds = (defIds: string[]) => tallyNames(defIds.map((id) => cardText(id).name));
  const laneText = (o: LaneOutcome) => {
    if (o.prevented) return 'damage prevented';
    if (o.blocked && o.damage > 0) return `blocked, but tramples for ${o.damage}`;
    if (o.blocked) return 'blocked';
    return o.damage > 0 ? `${o.damage} damage gets through` : 'no damage';
  };

  const lines: string[] = [];
  const out = (...more: string[]) => lines.push(...more);

  // Header ------------------------------------------------------------------------------------
  out(
    `You are ${names[me]}. Your opponent is ${names[them]}.`,
    `Turn ${view.turnNumber} (round ${Math.ceil(view.turnNumber / 2)}). ${
      view.turnPlayer === me ? 'It is your turn.' : `It is ${names[them]}'s turn.`
    }`,
  );
  if (view.status.kind === 'finished') {
    out(
      `GAME OVER: ${view.status.winner === me ? 'you won' : `${names[them]} won`} (${view.status.reason}).`,
    );
  } else if (view.combat) {
    const attacking = view.combat.attacker === me;
    out(
      `Combat is on: you are ${attacking ? 'attacking' : 'defending'}. ${
        view.combat.priority === me ? 'You have priority.' : `${names[them]} has priority.`
      }${view.combat.lastActionWasPass ? ' The last player passed: another pass resolves combat.' : ''}`,
    );
  }
  if (status === 'waiting') out(`Waiting for ${names[them]}.`);

  // Players -----------------------------------------------------------------------------------
  const level = (p: PlayerId) => {
    const real = view.players[p].shopLevel;
    const now = view.derived.effectiveShopLevel[p];
    return now === real ? `shop level ${real}` : `shop level ${real} (${now} this turn)`;
  };
  out(
    '',
    '## Players',
    `- You (${names[me]}): ${mine.life} life, ${level(me)}, upgrade costs ${
      view.derived.upgradeCost[me]
    }. Hand ${mine.handCount}, deck ${mine.deckCount}, discard ${mine.discard.length}.`,
    `- ${names[them]}: ${theirs.life} life, ${level(them)}. Hand ${theirs.handCount}${
      theirs.knownHand.length > 0
        ? ` (known to you: ${theirs.knownHand.map((id) => cardText(id).name).join(', ')})`
        : ''
    }, deck ${theirs.deckCount}, discard ${theirs.discard.length}.`,
  );
  // Currency and free refreshes only mean something on the turn player's turn.
  if (view.turnPlayer === me) {
    out(
      `This turn you have ${mine.currency} currency and ${mine.freeRefreshes} free refresh${
        mine.freeRefreshes === 1 ? '' : 'es'
      } left.`,
    );
  } else {
    out(`${names[them]} has ${theirs.currency} currency this turn.`);
  }

  // Your cards --------------------------------------------------------------------------------
  out('', '## Your hand', ...list(mine.hand ?? []));
  out('', '## Leaders');
  out(`- Yours: ${mine.leader === null ? '(none)' : describe(mine.leader, { cost: false })}`);
  out(
    `- ${names[them]}'s: ${theirs.leader === null ? '(none)' : describe(theirs.leader, { cost: false })}`,
  );
  out('', `## Your shop (${level(me)})`, ...list(mine.shop));
  out('', `## ${names[them]}'s shop`, ...list(theirs.shop, { text: false }));

  const turnPlayer = view.players[view.turnPlayer];
  if (turnPlayer.played.length > 0 || turnPlayer.bought.length > 0) {
    out('', `## This turn, ${view.turnPlayer === me ? 'you' : names[them]}`);
    if (turnPlayer.played.length > 0) out(`- Played: ${tally(turnPlayer.played)}`);
    if (turnPlayer.bought.length > 0) out(`- Bought: ${tallyIds(turnPlayer.bought)}`);
  }
  // On your turn, what your opponent did on theirs.
  const theirLast = view.turnPlayer === me ? theirs.lastTurn : null;
  if (theirLast && (theirLast.played.length > 0 || theirLast.bought.length > 0)) {
    out(
      '',
      `## ${names[them]}'s last turn`,
      `- Played: ${tallyIds(theirLast.played)}`,
      `- Bought: ${tallyIds(theirLast.bought)}`,
    );
  }
  if (view.turnEffects.length > 0) {
    out(
      '',
      '## Effects this turn',
      ...view.turnEffects.map((e) =>
        e.kind === 'shopDiscount'
          ? `  - Shop cards cost ${e.amount} less`
          : e.kind === 'shopLevel'
            ? `  - Shop counts as level ${e.level}`
            : '  - Free trade: you may buy from shop discard piles',
      ),
    );
  }

  // Combat ------------------------------------------------------------------------------------
  const combat = view.combat;
  if (combat) {
    out('', '## Combat lanes (outcome if combat resolved now)');
    if (combat.attackers.length === 0) out('  (no attacking units yet)');
    combat.attackers.forEach((a, i) => {
      const lane = view.derived.lanes.find((l) => l.attacker === a);
      const owner = combat.attacker === me ? 'your' : `${names[them]}'s`;
      const attached = combat.attachments[a] ?? [];
      const blockers = combat.blockers[a] ?? [];
      out(
        `- Lane ${i + 1}: ${owner} ${describe(a, { cost: false })}${
          attached.length ? ` with ${attached.map(nameOf).join(', ')} attached` : ''
        }${view.derived.creatures[a]?.unblockable ? ', unblockable' : ''}`,
        `  Blocked by: ${
          blockers.length === 0
            ? 'nothing'
            : blockers
                .map((b) => {
                  const on = combat.attachments[b] ?? [];
                  return `${describe(b, { cost: false })}${on.length ? ` with ${on.map(nameOf).join(', ')}` : ''}`;
                })
                .join('; ')
        }`,
      );
      if (lane) {
        out(
          `  → ${laneText(lane)} (power ${lane.power} vs blockers' health ${lane.blockDefense}; health ${lane.defense} vs blockers' power ${lane.blockPower})`,
        );
      }
    });
    const inLanes = new Set([
      ...combat.attackers,
      ...Object.values(combat.blockers).flat(),
      ...Object.values(combat.attachments).flat(),
    ]);
    for (const p of [me, them] as const) {
      const supports = view.players[p].battlefield.filter((iid) => !inLanes.has(iid));
      if (supports.length > 0) {
        out(
          `- ${p === me ? 'Your' : `${names[them]}'s`} supports in play:`,
          ...list(supports, { cost: false }),
        );
      }
    }
  }

  // Public piles ------------------------------------------------------------------------------
  out(
    '',
    '## Discard piles and other public cards',
    `- Your discard: ${tally(mine.discard)}`,
    `- ${names[them]}'s discard: ${tally(theirs.discard)}`,
  );
  if (view.exile.length > 0) out(`- Exiled: ${tally(view.exile)}`);
  const shopDiscards = TIERS.filter((t) => view.shopDiscards[t].length > 0);
  out(
    `- Shop piles (face down, cards left): ${TIERS.map((t) => `${t}-cost ${view.shopPileCounts[t]}`).join(', ')}`,
    `- Shop discard piles: ${
      shopDiscards.length === 0
        ? '(empty)'
        : shopDiscards.map((t) => `${t}-cost: ${tally(view.shopDiscards[t])}`).join('; ')
    }`,
  );

  // What happened -----------------------------------------------------------------------------
  if (input.log.length > 0) {
    out('', '## What happened since you last looked', ...input.log.map((l) => `- ${l}`));
  }

  // Choices -----------------------------------------------------------------------------------
  let choices: string[] = [];
  let pick: AgentState['pick'] = null;
  if (decision) {
    const pool = decision.kind === 'cards' ? (decision.cards ?? []) : decision.options;
    choices = pool.map((x) =>
      decision.kind === 'cards'
        ? describe(x as InstanceId)
        : optionLabel(decision.prompt, x as string),
    );
    pick = { min: decision.min, max: decision.max };
    const revealedOnly = (decision.revealed ?? []).filter((iid) => !decision.cards?.includes(iid));
    out(
      '',
      '## Decision',
      `${cardText(defIdOf(decision.source) ?? '').name}: ${promptText(decision.prompt)}`,
    );
    if (revealedOnly.length > 0) out('Also revealed (not choosable):', ...list(revealedOnly));
    out(
      decision.min === decision.max
        ? `Choose exactly ${decision.min}. Answer with ${decision.min === 1 ? 'one number' : 'a list of numbers'}.`
        : `Choose ${decision.min} to ${decision.max}. Answer with a list of numbers${decision.min === 0 ? ' (an empty list chooses none)' : ''}.`,
    );
  } else if (actions.length > 0) {
    choices = actions.map((a) => describeAction(a));
  }
  if (choices.length > 0) {
    out('', '## Your options', ...choices.map((c, i) => `${i + 1}. ${c}`));
  } else if (!finished) {
    out('', `## Your options`, `  (none: it's ${names[them]}'s move; wait for your turn)`);
  }

  return { version: input.version, status, text: lines.join('\n'), choices, pick };

  function describeAction(a: Action): string {
    switch (a.type) {
      case 'playCard': {
        const defId = defIdOf(a.iid);
        const def = defId ? getCardDef(defId) : null;
        const name = nameOf(a.iid);
        if (a.target !== undefined) {
          const targetOwner = view.cards[a.target]?.owner === me ? 'your' : `${names[them]}'s`;
          const verb =
            def?.type === 'creature' ? `block ${targetOwner}` : `attach it to ${targetOwner}`;
          const preview = input.previewLanes(a);
          const attacker =
            combat?.attackers.includes(a.target) === true
              ? a.target
              : combat?.attackers.find(
                  (x) =>
                    (combat.blockers[x] ?? []).includes(a.target!) ||
                    (combat.attachments[x] ?? []).includes(a.target!),
                );
          const lane = preview?.find((l) => l.attacker === attacker);
          return `Play ${name}: ${verb} ${nameOf(a.target)} (${statsOf(a.target)})${
            lane ? ` → that lane: ${laneText(lane)}` : ''
          }`;
        }
        if (def?.type === 'currency') {
          return `Play ${name} (+${view.derived.currencyValues[a.iid] ?? def.value ?? 0} currency)`;
        }
        if (def?.type === 'leader') {
          return `Play ${name} as your leader${mine.leader !== null ? ` (replaces ${nameOf(mine.leader)})` : ''}`;
        }
        if (def?.type === 'creature' || def?.supportKind === 'permanent') {
          if (!combat) return `Play ${name}: attack (starts combat)`;
          return `Play ${name} into combat`;
        }
        return `Play ${name}`;
      }
      case 'pass':
        return view.combat?.lastActionWasPass
          ? 'Pass (your opponent just passed: this resolves combat)'
          : 'Pass';
      case 'buyShopCard':
        return `Buy ${nameOf(a.iid)} from your shop for ${view.derived.costs[a.iid] ?? '?'}`;
      case 'buyFromShopDiscard':
        return `Buy ${nameOf(a.iid)} from a shop discard pile for ${view.derived.costs[a.iid] ?? '?'}`;
      case 'buyBasic': {
        const def = getCardDef(a.cardId);
        return `Buy ${cardText(a.cardId).name} for ${def.cost} (worth ${def.value})`;
      }
      case 'refreshShop':
        return `Refresh your shop from the ${a.tier}-cost pile (${
          a.payment === 'free'
            ? 'free'
            : a.payment === 'currency'
              ? `pay ${DEFAULT_RULES.paidRefresh.currency} currency`
              : `pay ${DEFAULT_RULES.paidRefresh.life} life`
        })`;
      case 'upgradeShop':
        return `Upgrade your shop to level ${mine.shopLevel + 1} for ${view.derived.upgradeCost[me]}`;
      case 'worship':
        return 'Worship (add a worship counter to your leader)';
      case 'endTurn':
        return 'End your turn';
      default:
        return a.type;
    }
  }
}
