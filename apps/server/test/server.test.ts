import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PlayerId } from '@acg/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ClientMessage, CreatedRoom, ServerMessage } from '../src/protocol';
import { startServer, type RunningServer } from '../src/server';

let server: RunningServer;
let base: string;
const sockets: WebSocket[] = [];

beforeEach(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1', dataDir: null });
  base = `127.0.0.1:${server.port}`;
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server.close();
});

async function createRoom(): Promise<CreatedRoom> {
  const res = await fetch(`http://${base}/api/rooms`, {
    method: 'POST',
    body: JSON.stringify({ names: ['Ann', 'Bob'], seed: 9 }),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as CreatedRoom;
}

/** A test client: sends messages and waits for the next one of a given type. */
async function connect() {
  const socket = new WebSocket(`ws://${base}/ws`);
  sockets.push(socket);
  const inbox: ServerMessage[] = [];
  const waiters: (() => void)[] = [];
  socket.on('message', (data) => {
    inbox.push(JSON.parse(String(data)) as ServerMessage);
    for (const w of waiters.splice(0)) w();
  });
  await new Promise((resolve) => socket.once('open', resolve));
  return {
    send: (m: ClientMessage) => socket.send(JSON.stringify(m)),
    async next<T extends ServerMessage['type']>(type: T) {
      for (;;) {
        const i = inbox.findIndex((m) => m.type === type);
        if (i >= 0) return inbox.splice(i, 1)[0] as Extract<ServerMessage, { type: T }>;
        await new Promise<void>((resolve) => waiters.push(resolve));
      }
    },
  };
}

describe('game server', () => {
  it('creates a game with a different secret token for each seat', async () => {
    const created = await createRoom();
    expect(created.names).toEqual(['Ann', 'Bob']);
    expect(created.tokens[0]).not.toEqual(created.tokens[1]);
    expect(created.tokens[0].length).toBeGreaterThanOrEqual(32);
  });

  it('turns away a wrong token', async () => {
    const { room } = await createRoom();
    const client = await connect();
    client.send({ type: 'join', room, token: 'guess' });
    expect((await client.next('error')).message).toMatch(/wrong seat token/);
  });

  it('plays a move and sends each seat its own update', async () => {
    const { room, tokens } = await createRoom();
    const clients = await Promise.all([connect(), connect()]);
    const states = await Promise.all(
      clients.map(async (c, seat) => {
        c.send({ type: 'join', room, token: tokens[seat]! });
        expect(await c.next('joined')).toMatchObject({ seat, names: ['Ann', 'Bob'] });
        return c.next('state');
      }),
    );
    const mover = states.findIndex((s) => s.legal.some((a) => a.type === 'endTurn')) as PlayerId;
    const watcher = mover === 0 ? 1 : 0;
    expect(states[mover]!.view.players[watcher].hand).toBeNull();

    // A stale version is rejected, the right one is played.
    clients[mover]!.send({ type: 'act', action: { type: 'endTurn', player: mover }, version: 3 });
    expect((await clients[mover]!.next('rejected')).error).toMatch(/moved on/);
    clients[mover]!.send({ type: 'act', action: { type: 'endTurn', player: mover }, version: 0 });
    const [moverUpdate, watcherUpdate] = await Promise.all([
      clients[mover]!.next('state'),
      clients[watcher]!.next('state'),
    ]);
    expect(moverUpdate.version).toBe(1);
    expect(watcherUpdate.version).toBe(1);
    expect(watcherUpdate.view.viewer).toBe(watcher);
    expect(watcherUpdate.view.players[mover].hand).toBeNull();
    expect(watcherUpdate.events.some((e) => e.type === 'turnEnded')).toBe(true);
    expect(watcherUpdate.log.length).toBeGreaterThan(0);
  });

  it('rejects malformed actions without breaking the game', async () => {
    const { room, tokens } = await createRoom();
    const client = await connect();
    client.send({ type: 'join', room, token: tokens[0] });
    await client.next('state');
    client.send({ type: 'act', action: { type: 'nonsense' } as never, version: 0 });
    expect(await client.next('rejected')).toMatchObject({ version: 0 });
    client.send({ type: 'explain', id: 7, action: { type: 'endTurn', player: 1 } });
    expect(await client.next('explained')).toMatchObject({ id: 7, reason: expect.any(String) });
  });

  it('treats a saved game that no longer replays as unknown, and keeps running', async () => {
    // A saved game whose moves the current rules refuse (as after a rule change).
    const dataDir = mkdtempSync(path.join(tmpdir(), 'acg-records-'));
    writeFileSync(
      path.join(dataDir, 'broken-game.json'),
      JSON.stringify({
        room: 'broken-game',
        seed: 1,
        names: ['Ann', 'Bob'],
        tokens: ['token-for-ann-0000', 'token-for-bob-0000'],
        createdAt: 0,
        actions: [
          { type: 'endTurn', player: 0 },
          { type: 'endTurn', player: 0 },
        ],
      }),
    );
    const withData = await startServer({ port: 0, host: '127.0.0.1', dataDir });
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const url = `http://127.0.0.1:${withData.port}`;
      const res = await fetch(`${url}/api/seat/state`, {
        headers: { authorization: 'Seat broken-game/token-for-ann-0000' },
      });
      expect(res.status).toBe(401);
      expect(errors.join(' ')).toMatch(/replay failed/);
      expect((await fetch(`${url}/api/health`)).status).toBe(200);
    } finally {
      console.error = original;
      await withData.close();
      rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
