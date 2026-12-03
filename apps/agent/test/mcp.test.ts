import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { CreatedRoom } from '@acg/server/protocol';
import { startServer, type RunningServer } from '@acg/server/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/*
 * The MCP server as Claude Code would run it: a child process speaking JSON-RPC over stdio,
 * talking to a real game server.
 */

const MCP = fileURLToPath(new URL('../src/mcp.ts', import.meta.url));

let server: RunningServer;
let base: string;
let child: ChildProcessWithoutNullStreams;
let nextId = 1;
const waiting = new Map<number, (message: { result?: unknown; error?: unknown }) => void>();

beforeEach(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1', dataDir: null });
  base = `http://127.0.0.1:${server.port}`;
  child = spawn(process.execPath, [MCP], {
    env: { ...process.env, ACG_SERVER: base, ACG_WAIT_SECONDS: '1' },
  });
  let buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk;
    let newline: number;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const message = JSON.parse(buffer.slice(0, newline)) as {
        id: number;
        result?: unknown;
        error?: unknown;
      };
      buffer = buffer.slice(newline + 1);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    }
  });
});
afterEach(async () => {
  child.kill();
  await server.close();
});

function rpc(method: string, params: Record<string, unknown> = {}) {
  const id = nextId++;
  return new Promise<{ result?: unknown; error?: unknown }>((resolve) => {
    waiting.set(id, resolve);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
}

/** Calls a tool and returns its text. */
async function call(name: string, args: Record<string, unknown> = {}) {
  const { result } = await rpc('tools/call', { name, arguments: args });
  const { content, isError } = result as { content: { text: string }[]; isError?: boolean };
  return { text: content[0]!.text, isError: isError === true };
}

async function createGame(): Promise<CreatedRoom> {
  const res = await fetch(`${base}/api/rooms`, {
    method: 'POST',
    body: JSON.stringify({ names: ['Mart', 'Claude'], seed: 4 }),
  });
  return (await res.json()) as CreatedRoom;
}

/** The human's seat, through the same seat API. */
async function humanState(created: CreatedRoom) {
  const res = await fetch(`${base}/api/seat/state`, {
    headers: { authorization: `Seat ${created.room}/${created.tokens[0]}` },
  });
  return (await res.json()) as { code: string; status: string; choices: string[] };
}

/** A move by the human's seat. */
async function humanAct(created: CreatedRoom, state: { code: string }, choice: number) {
  await fetch(`${base}/api/seat/act`, {
    method: 'POST',
    headers: { authorization: `Seat ${created.room}/${created.tokens[0]}` },
    body: JSON.stringify({ code: state.code, choice }),
  });
}

/** The number of an option in the agent's text, e.g. "7. End your turn" → 7. */
const optionNumber = (text: string, option: string) =>
  Number(new RegExp(`^(\\d+)\\. ${option}`, 'm').exec(text)?.[1]);

/** The code the state ends with: 'Answer with act: code = "Ab3_x9Qz", …' → Ab3_x9Qz. */
const codeOf = (text: string) => /code = "([A-Za-z0-9_-]+)"/.exec(text)?.[1];

describe('MCP server', () => {
  it('introduces itself and lists its tools', async () => {
    const init = (await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {} }))
      .result as { protocolVersion: string; capabilities: { tools: object } };
    expect(init.protocolVersion).toBe('2025-06-18');
    expect(init.capabilities.tools).toBeTruthy();
    const { tools } = (await rpc('tools/list')).result as { tools: { name: string }[] };
    expect(tools.map((t) => t.name)).toEqual([
      'join_game',
      'get_state',
      'wait_for_turn',
      'act',
      'card',
      'all_cards',
      'rules',
      'game_log',
    ]);
    expect((await rpc('no/such/method')).error).toBeTruthy();
  });

  it('joins with an invite link and plays turns against a human', async () => {
    const created = await createGame();
    const invite = `http://localhost:5199/#/join/${created.room}/${created.tokens[1]}`;

    expect((await call('get_state')).isError).toBe(true); // not joined yet
    const joined = await call('join_game', { invite });
    expect(joined.text).toContain(`Joined game ${created.room}`);
    expect(joined.text).toContain('You are Claude. Your opponent is Mart.');

    // If the human moves first, the agent waits (and is told to keep waiting), then the human
    // ends their turn.
    const human = await humanState(created);
    if (human.status === 'your-move') {
      expect((await call('wait_for_turn')).text).toMatch(/still thinking/);
      const end = human.choices.indexOf('End your turn') + 1;
      await humanAct(created, human, end);
    }

    const turn = await call('wait_for_turn');
    expect(turn.text).toContain('## Your options');
    const code = codeOf(turn.text);
    expect(code).toBeTruthy();
    expect((await call('act', { code, choice: 999 })).text).toMatch(/wasn't made: Choose 1 to/);
    expect((await call('act', { choice: 1 })).isError).toBe(true); // no code

    const after = await call('act', { code, choice: optionNumber(turn.text, 'End your turn') });
    expect(after.isError).toBe(false);
    expect(after.text).toContain("It's your opponent's move");
    expect((await humanState(created)).status).toBe('your-move');
    expect((await call('game_log')).text).toContain('Claude');
  });

  it('refuses a second move made without seeing the state in between', async () => {
    const created = await createGame();
    await call('join_game', { invite: `${created.room}/${created.tokens[1]}` });
    const human = await humanState(created);
    if (human.status === 'your-move') {
      await humanAct(created, human, human.choices.indexOf('End your turn') + 1);
    }
    const turn = await call('wait_for_turn');
    const code = codeOf(turn.text);
    const play = optionNumber(turn.text, 'Play ');
    expect(play).toBeGreaterThan(0);
    // Two moves sent together, both answering the same state: only the first is made.
    const [first, second] = await Promise.all([
      call('act', { code, choice: play }),
      call('act', { code, choice: play }),
    ]);
    expect(first.text).not.toMatch(/wasn't made/);
    expect(second.text).toMatch(/wasn't made: .* is not the current state's code/);
    // The next state's code can't be guessed from this one: it's random, not a counter.
    const next = codeOf(first.text);
    expect(next).toBeTruthy();
    expect(next).not.toBe(code);
    const guess = await call('act', { code: `${code}x`, choice: 1 });
    expect(guess.text).toMatch(/wasn't made/);
    expect((await call('act', { code: next, choice: 1 })).text).not.toMatch(/wasn't made/);
  });

  it('leaves out sections the agent has already seen, unless asked for everything', async () => {
    const created = await createGame();
    const joined = await call('join_game', { invite: `${created.room}/${created.tokens[1]}` });
    expect(joined.text).toContain('## Leaders');
    expect(joined.text).not.toMatch(/left out/);

    const again = await call('get_state');
    expect(again.text).not.toContain('## Leaders');
    expect(again.text).toMatch(/Unchanged since you last saw them, so left out: .*Leaders/);
    expect(again.text).toContain('## Your options');

    const full = await call('get_state', { full: true });
    expect(full.text).toContain('## Leaders');
    expect(full.text).not.toMatch(/left out/);
  });

  it('looks up cards and rules, and rejects a bad invite', async () => {
    expect((await call('card', { name: 'Knight' })).text).toMatch(/^Knight \(Unit/);
    expect((await call('rules')).text).toMatch(/^# Rules/);
    expect((await call('all_cards')).text.split('\n').length).toBeGreaterThan(80);
    const bad = await call('join_game', { invite: 'not a link' });
    expect(bad.isError).toBe(true);
  });
});
