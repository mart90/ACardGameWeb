/*
 * HTTP API for one seat, for an AI player (wrapped as MCP tools by apps/agent). Requests carry
 * the seat in an `Authorization: Seat <room>/<token>` header: the same secret as the invite link.
 * Everything returned is what that seat may see, rendered as text (see agent.ts).
 *
 *   GET  /api/seat/state?since=V          the game now, with log lines after version V
 *   GET  /api/seat/wait?since=V&timeout=S  waits (up to S seconds) until it's your move or the
 *                                         game ends, then answers like /state
 *   POST /api/seat/act?since=V {code, choice}
 *                                         plays a numbered choice (a list for decisions),
 *                                         answering the state with that code
 *   GET  /api/seat/log                    the whole log, as this seat saw it
 *   GET  /api/rules                       the rules
 *   GET  /api/cards?name=N                one card's text (or every card, without a name)
 *
 * Each state carries a code that a move must quote. Codes are random, so a move can only answer a
 * state the agent has actually read: a second move sent before reading the state the first one
 * produced can't know that state's code, and is refused.
 */
import { createHmac, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describeCard, findCards, RULES_TEXT } from '@acg/content';
import { CARD_LIBRARY, type PlayerId } from '@acg/engine';
import { actionForChoice, renderAgentState, type AgentState } from './agent';
import { ROOM_ID, type Room } from './room';

const MAX_WAIT_SECONDS = 300;

export interface AgentApiOptions {
  getRoom(id: string): Room | null;
  onChange(room: Room): void;
  readBody(req: IncomingMessage): Promise<string>;
  sendJson(res: ServerResponse, status: number, body: unknown): void;
}

/** A state as the seat API sends it: the agent's text, and the code a move must quote. */
export type SeatState = AgentState & { code: string };

// Codes are derived from a secret made at startup, so nothing needs storing. After a restart the
// codes change, and the next move is refused once with the current state.
const SECRET = randomBytes(32);

/** The code of a seat's state at a version: unguessable without having been shown it. */
export function stateCode(room: Room, seat: PlayerId, version = room.version): string {
  return createHmac('sha256', SECRET)
    .update(`${room.record.room}/${seat}/${version}`)
    .digest('base64url')
    .slice(0, 8);
}

export function agentState(room: Room, seat: PlayerId, since: number): SeatState {
  const { view, legal, version } = room.snapshot(seat);
  const state = renderAgentState({
    view,
    legal,
    version,
    names: room.record.names,
    log: room.logSince(seat, since),
    previewLanes: (action) => room.previewLanes(seat, action),
  });
  return { ...state, code: stateCode(room, seat, version) };
}

/** Handles `/api/seat/*`, `/api/rules` and `/api/cards`. Returns false for other paths. */
export function handleAgentRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: AgentApiOptions,
): boolean {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const { sendJson } = options;

  if (req.method === 'GET' && url.pathname === '/api/rules') {
    sendJson(res, 200, { text: RULES_TEXT });
    return true;
  }
  if (req.method === 'GET' && url.pathname === '/api/cards') {
    const name = url.searchParams.get('name');
    const ids = name ? findCards(name) : CARD_LIBRARY.map((c) => c.id);
    sendJson(res, ids.length ? 200 : 404, {
      text: ids.length ? ids.map((id) => describeCard(id)).join('\n') : `No card called "${name}"`,
    });
    return true;
  }
  if (!url.pathname.startsWith('/api/seat/')) return false;

  // The seat: "Seat <room>/<token>".
  const match = /^Seat ([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(req.headers.authorization ?? '');
  const room = match && ROOM_ID.test(match[1]!) ? options.getRoom(match[1]!) : null;
  const seat = room && match ? room.seatFor(match[2]!) : null;
  if (!room || seat === null) {
    sendJson(res, 401, { error: 'No such game, or wrong seat token' });
    return true;
  }
  // Using the seat takes it: a game waiting in its lobby starts once both players are in.
  if (room.join(seat)) options.onChange(room);
  const since = Math.max(0, Number(url.searchParams.get('since') ?? 0) || 0);

  if (req.method === 'GET' && url.pathname === '/api/seat/state') {
    sendJson(res, 200, agentState(room, seat, since));
  } else if (req.method === 'GET' && url.pathname === '/api/seat/log') {
    sendJson(res, 200, { log: room.log(seat) });
  } else if (req.method === 'GET' && url.pathname === '/api/seat/wait') {
    const seconds = Math.min(
      MAX_WAIT_SECONDS,
      Math.max(1, Number(url.searchParams.get('timeout')) || 120),
    );
    const ready = () => agentState(room, seat, since).status !== 'waiting';
    if (ready()) {
      sendJson(res, 200, agentState(room, seat, since));
      return true;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      unsubscribe();
      if (!res.writableEnded) sendJson(res, 200, agentState(room, seat, since));
    };
    const unsubscribe = room.subscribe(seat, () => ready() && finish());
    const timer = setTimeout(finish, seconds * 1000);
    req.on('close', () => {
      done = true;
      clearTimeout(timer);
      unsubscribe();
    });
  } else if (req.method === 'POST' && url.pathname === '/api/seat/act') {
    void options.readBody(req).then(
      (raw) => {
        const usage = 'Send JSON: {"code": "<code from the state>", "choice": N}';
        let body: { code?: unknown; choice?: unknown };
        try {
          body = JSON.parse(raw) as typeof body;
        } catch {
          return sendJson(res, 400, { error: usage });
        }
        const { code, choice } = body;
        const valid =
          typeof code === 'string' &&
          (typeof choice === 'number' ||
            (Array.isArray(choice) && choice.every((n) => typeof n === 'number')));
        if (!valid) return sendJson(res, 400, { error: usage });
        if (code !== stateCode(room, seat)) {
          return sendJson(res, 409, {
            error: "That code isn't the current state's: look at the new state first",
            state: agentState(room, seat, since),
          });
        }
        const { view, legal, version } = room.snapshot(seat);
        const action = actionForChoice(view, legal, choice as number | number[]);
        if (typeof action === 'string') {
          return sendJson(res, 422, { error: action, state: agentState(room, seat, since) });
        }
        const result = room.act(seat, action, version);
        if (!result.ok) {
          return sendJson(res, 422, {
            error: result.error,
            state: agentState(room, seat, since),
          });
        }
        options.onChange(room);
        sendJson(res, 200, agentState(room, seat, since));
      },
      () => sendJson(res, 400, { error: 'Bad request' }),
    );
  } else {
    sendJson(res, 404, { error: 'Not found' });
  }
  return true;
}
