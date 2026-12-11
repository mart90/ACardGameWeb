import { randomBytes, randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import type { CreatedRoom, CreateRoomRequest, ServerMessage } from './protocol';
import { handleAgentRequest } from './agent-api';
import { RecordStore } from './records';
import { Room, validName, type RoomOptions } from './room';
import { createSession } from './session';

export interface ServerOptions {
  port: number;
  host?: string;
  /** Where game records are saved. Null keeps games in memory only (tests). */
  dataDir: string | null;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

const DEFAULT_NAMES: [string, string] = ['Player 1', 'Player 2'];
const MAX_BODY = 10_000;
/**
 * How often open sockets are pinged. Proxies close quiet connections (Cloudflare after about 100
 * seconds), and a player can easily think that long; the pings keep the connection busy. A socket
 * that missed the previous ping is dead and gets closed.
 */
const PING_MS = 30_000;

const secret = (bytes: number) => randomBytes(bytes).toString('base64url');

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
      if (body.length > MAX_BODY) reject(new Error('Request body too large'));
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function validNames(names: unknown): names is [string, string] {
  return Array.isArray(names) && names.length === 2 && names.every(validName);
}

/**
 * The game server: `POST /api/rooms` creates a game and returns a secret token per seat; a
 * WebSocket at `/ws` joins a seat with its token and then plays (see protocol.ts). Timed games run
 * their clocks here.
 */
export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const store = options.dataDir === null ? null : new RecordStore(options.dataDir);
  const rooms = new Map<string, Room>();
  // A room that acts by itself (a clock ran out) is saved like after any other action.
  const roomOptions: RoomOptions = { onAutoAction: (room) => store?.save(room.record) };

  const getRoom = (id: string): Room | null => {
    const open = rooms.get(id);
    if (open) return open;
    const record = store?.load(id);
    if (!record) return null;
    // A saved game replays under the current rules; after a rule change an old one may not.
    let room: Room;
    try {
      room = Room.fromRecord(record, roomOptions);
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
      return null;
    }
    rooms.set(id, room);
    return room;
  };

  const agentApi = {
    getRoom,
    onChange: (room: Room) => store?.save(room.record),
    readBody,
    sendJson,
  };

  const http = createServer((req, res) => {
    void (async () => {
      try {
        if (handleAgentRequest(req, res, agentApi)) return;
        if (req.method === 'GET' && req.url === '/api/health') {
          sendJson(res, 200, { ok: true });
        } else if (req.method === 'POST' && req.url === '/api/rooms') {
          const raw = await readBody(req);
          const body = (raw ? JSON.parse(raw) : {}) as CreateRoomRequest;
          const names = validNames(body.names) ? body.names : DEFAULT_NAMES;
          const seed = Number.isSafeInteger(body.seed) ? body.seed! : randomInt(2 ** 31);
          const id = secret(9);
          const tokens: [string, string] = [secret(24), secret(24)];
          const room = Room.create(id, seed, names, tokens, {
            ...roomOptions,
            lobby: body.lobby === true,
            settings: { timer: body.timer === true },
          });
          rooms.set(id, room);
          store?.save(room.record);
          const created: CreatedRoom = { room: id, names, tokens };
          sendJson(res, 201, created);
        } else {
          sendJson(res, 404, { error: 'Not found' });
        }
      } catch (e) {
        sendJson(res, 400, { error: e instanceof Error ? e.message : 'Bad request' });
      }
    })();
  });

  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 64 * 1024 });
  const alive = new WeakSet<WebSocket>();
  const pinger = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
    }
  }, PING_MS);
  wss.on('close', () => clearInterval(pinger));

  wss.on('connection', (socket) => {
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    const session = createSession({
      getRoom,
      onChange: (room) => store?.save(room.record),
      send: (message: ServerMessage) => socket.send(JSON.stringify(message)),
      disconnect: () => socket.close(),
    });
    socket.on('message', (data) => session.receive(String(data)));
    socket.on('close', () => session.close());
  });

  await new Promise<void>((resolve) => http.listen(options.port, options.host, resolve));
  const { port } = http.address() as AddressInfo;

  return {
    port,
    close: () =>
      new Promise<void>((resolve) => {
        for (const client of wss.clients) client.terminate();
        for (const room of rooms.values()) room.dispose();
        wss.close();
        http.close(() => resolve());
      }),
  };
}
