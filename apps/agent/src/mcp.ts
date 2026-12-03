/*
 * MCP server that lets an AI agent (e.g. Claude Code) play one seat of an online game.
 *
 * It speaks MCP over stdio (newline-delimited JSON-RPC) and talks to the game server's seat API
 * over HTTP. It has no dependencies and no access to the game state: everything it returns came
 * from the server for this seat, as text. Run it with Node 26+ (which runs TypeScript directly):
 *
 *   node apps/agent/src/mcp.ts            (ACG_SERVER defaults to http://127.0.0.1:5200)
 */
import { createInterface } from 'node:readline';

const SERVER = (process.env.ACG_SERVER ?? 'http://127.0.0.1:5200').replace(/\/$/, '');
/** How long one wait_for_turn call waits before returning "still waiting". */
const WAIT_SECONDS = Number(process.env.ACG_WAIT_SECONDS ?? 240);

interface AgentState {
  version: number;
  /** Random, and new with every state: a move must quote it, so it answers a state the agent read. */
  code: string;
  status: 'your-move' | 'waiting' | 'finished';
  text: string;
  choices: string[];
  pick: { min: number; max: number } | null;
}

interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run(args: Record<string, unknown>): Promise<string>;
}

class ToolError extends Error {}

// The seat this process plays, the newest state version the agent has been shown (for the log
// lines it hasn't seen), and the
// sections of the state it has seen (by heading), so unchanged ones can be left out.
let seat: { room: string; token: string } | null = null;
let seen = 0;
let shown = new Map<string, string>();

/** Sections shown every time: they're new each time, or needed to answer. */
const ALWAYS = new Set(['What happened since you last looked', 'Decision', 'Your options']);

async function api<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (seat) headers.authorization = `Seat ${seat.room}/${seat.token}`;
  let res: Response;
  try {
    res = await fetch(`${SERVER}${path}`, { ...init, headers });
  } catch {
    throw new ToolError(`Can't reach the game server at ${SERVER}. Is it running?`);
  }
  return { status: res.status, body: (await res.json()) as T };
}

function needSeat(): void {
  if (!seat) throw new ToolError('Join a game first with join_game.');
}

/**
 * The state as the agent reads it, with a reminder of how to answer. Unless `full`, sections the
 * agent has already seen, unchanged, are left out and named instead.
 */
function present(state: AgentState, full = false): string {
  seen = Math.max(seen, state.version);
  const [header, ...sections] = state.text.split(/\n\n(?=## )/);
  const keyOf = (section: string) =>
    section
      .slice(3, section.includes('\n') ? section.indexOf('\n') : undefined)
      .replace(/\s*\(.*\)$/, '');
  const now = new Map(sections.map((s) => [keyOf(s), s]));
  const unchanged = full
    ? []
    : [...now].filter(([key, s]) => !ALWAYS.has(key) && shown.get(key) === s).map(([k]) => k);
  const gone = full ? [] : [...shown.keys()].filter((key) => !now.has(key) && !ALWAYS.has(key));
  shown = now;

  const notes = [
    unchanged.length > 0 &&
      `Unchanged since you last saw them, so left out: ${unchanged.join(', ')}.`,
    gone.length > 0 && `No longer shown (empty or over): ${gone.join(', ')}.`,
  ].filter(Boolean);
  const kept = [...now].filter(([key]) => !unchanged.includes(key)).map(([, s]) => s);
  const text = [header, ...(notes.length > 0 ? [`(${notes.join(' ')})`] : []), ...kept].join(
    '\n\n',
  );

  const answer = (what: string) => `Answer with act: code = "${state.code}", choice = ${what}.`;
  const how =
    state.status === 'finished'
      ? 'The game is over. Use game_log for the full record.'
      : state.status === 'waiting'
        ? "It's your opponent's move. Call wait_for_turn."
        : state.pick
          ? answer(
              `a list of numbers (pick ${
                state.pick.min === state.pick.max
                  ? state.pick.min
                  : `${state.pick.min} to ${state.pick.max}`
              })`,
            )
          : answer('one number');
  return `${text}\n\n(${how})`;
}

const tools: Tool[] = [
  {
    name: 'join_game',
    description:
      'Take your seat in a game, using the invite link (or "room/token") you were given. Returns the game state.',
    inputSchema: {
      type: 'object',
      properties: { invite: { type: 'string', description: 'The invite link' } },
      required: ['invite'],
    },
    async run(args) {
      const invite = String(args.invite ?? '');
      const match = /([A-Za-z0-9_-]{6,64})\/([A-Za-z0-9_-]{16,})\s*$/.exec(invite);
      if (!match)
        throw new ToolError('That is not an invite link: expected …#/join/<room>/<token>.');
      seat = { room: match[1]!, token: match[2]! };
      seen = 0;
      shown = new Map();
      const { status, body } = await api<AgentState & { error?: string }>(
        '/api/seat/state?since=0',
      );
      if (status !== 200) {
        seat = null;
        throw new ToolError(body.error ?? `The server answered ${status}`);
      }
      return `Joined game ${match[1]}.\n\n${present(body)}`;
    },
  },
  {
    name: 'get_state',
    description:
      'The game as you can see it now: life, hands, shops, combat, public piles, what happened since you last looked, and your numbered options. Sections you have already seen unchanged are left out, unless full is true.',
    inputSchema: {
      type: 'object',
      properties: {
        full: { type: 'boolean', description: 'Show every section, changed or not' },
      },
    },
    async run(args) {
      needSeat();
      const { body } = await api<AgentState>(`/api/seat/state?since=${seen}`);
      return present(body, args.full === true);
    },
  },
  {
    name: 'wait_for_turn',
    description: `Waits until it's your move (or the game ends), up to ${WAIT_SECONDS} seconds, then returns the state. If your opponent is still thinking, it says so: call it again.`,
    inputSchema: { type: 'object', properties: {} },
    async run() {
      needSeat();
      const { body } = await api<AgentState>(
        `/api/seat/wait?since=${seen}&timeout=${WAIT_SECONDS}`,
      );
      if (body.status === 'waiting') {
        return 'Your opponent is still thinking. Call wait_for_turn again.';
      }
      return present(body);
    },
  },
  {
    name: 'act',
    description:
      'Make one move: the number of one of your options (for a decision, a list of numbers), and the code of the state you are answering. Returns the new state, with a new code and new option numbers: read it before the next move. A move quoting an old code is refused.',
    inputSchema: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: 'The code from the end of the state you are answering',
        },
        choice: {
          description: 'An option number, or a list of numbers for a decision',
          oneOf: [{ type: 'integer' }, { type: 'array', items: { type: 'integer' } }],
        },
      },
      required: ['code', 'choice'],
    },
    async run(args) {
      needSeat();
      const { code, choice } = args;
      if (typeof code !== 'string') {
        throw new ToolError('Give the code too: it is at the end of the state you are answering.');
      }
      const { status, body } = await api<AgentState & { error?: string; state?: AgentState }>(
        `/api/seat/act?since=${seen}`,
        { method: 'POST', body: JSON.stringify({ code, choice }) },
      );
      if (status === 200) return present(body);
      const current = body.state ? `\n\n${present(body.state)}` : '';
      const why =
        status === 409
          ? `"${code}" is not the current state's code. Make one move per message, and read the new state before choosing the next one`
          : (body.error ?? `the server answered ${status}`);
      return `That move wasn't made: ${why}.${current}`;
    },
  },
  {
    name: 'card',
    description: 'Look up a card by name: its type, cost, stats and rules text.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' } },
      required: ['name'],
    },
    async run(args) {
      const { body } = await api<{ text: string }>(
        `/api/cards?name=${encodeURIComponent(String(args.name ?? ''))}`,
      );
      return body.text;
    },
  },
  {
    name: 'all_cards',
    description: 'Every card in the game, one per line (type, cost, stats, rules text).',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const { body } = await api<{ text: string }>('/api/cards');
      return body.text;
    },
  },
  {
    name: 'rules',
    description: 'The rules of the game.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      const { body } = await api<{ text: string }>('/api/rules');
      return body.text;
    },
  },
  {
    name: 'game_log',
    description: 'Everything that happened in your current game so far, as you saw it.',
    inputSchema: { type: 'object', properties: {} },
    async run() {
      needSeat();
      const { body } = await api<{ log: string[] }>('/api/seat/log');
      return body.log.join('\n');
    },
  },
];

// MCP over stdio ------------------------------------------------------------------------------

type Id = string | number;
interface Request {
  jsonrpc: '2.0';
  id?: Id;
  method: string;
  params?: Record<string, unknown>;
}

const write = (message: unknown): void => {
  process.stdout.write(`${JSON.stringify(message)}\n`);
};
const reply = (id: Id, result: unknown) => write({ jsonrpc: '2.0', id, result });
const fail = (id: Id, code: number, message: string) =>
  write({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(request: Request): Promise<void> {
  const { id, method, params = {} } = request;
  if (id === undefined) return; // A notification (initialized, cancelled): nothing to answer.
  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: params.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'acg-game', version: '0.1.0' },
        instructions:
          'Tools for playing one seat of the card game. join_game with your invite link, then loop: wait_for_turn, read the state, act (one move per message, quoting the code of the state you are answering).',
      });
    case 'ping':
      return reply(id, {});
    case 'tools/list':
      return reply(id, {
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        })),
      });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params.name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${String(params.name)}`);
      try {
        const text = await tool.run((params.arguments ?? {}) as Record<string, unknown>);
        return reply(id, { content: [{ type: 'text', text }] });
      } catch (e) {
        const text = e instanceof ToolError ? e.message : `Something went wrong: ${String(e)}`;
        return reply(id, { content: [{ type: 'text', text }], isError: true });
      }
    }
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

const lines = createInterface({ input: process.stdin });
lines.on('line', (line) => {
  if (!line.trim()) return;
  let request: Request;
  try {
    request = JSON.parse(line) as Request;
  } catch {
    write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  void handle(request);
});
