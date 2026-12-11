import type { Action, GameView, LaneOutcome, PlayerId } from '@acg/engine';
import type { ClientMessage, RoomInfo, ServerMessage } from '@acg/server/protocol';
import type { Snapshot } from './client';

/** The bits of a WebSocket the client uses, so tests can plug in an in-memory connection. */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
}

export type SocketFactory = (url: string) => SocketLike;

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'failed';

export type StateMessage = Extract<ServerMessage, { type: 'state' }>;

export interface OnlineHandlers {
  onJoined(seat: PlayerId, names: [string, string]): void;
  /**
   * A new state. `fresh` is true right after (re)joining: the log is the whole log then.
   * `previous` is the view before it (null on the first state).
   */
  onState(message: StateMessage, fresh: boolean, previous: GameView | null): void;
  onRejected(error: string): void;
  /** The room: names, whether both players are here, settings and the clock. */
  onRoom?(info: RoomInfo): void;
  onStatus(status: ConnectionStatus, error?: string): void;
}

/** Same-origin WebSocket URL of the game server (Vite proxies /ws to it in development). */
export function serverSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

const defaultSocket: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike;

/**
 * A seat in an online game. Keeps the latest state the server sent, sends actions, and
 * reconnects (and rejoins) if the connection drops. Everything it holds came from the server
 * for this seat, so it never has more than this player may see.
 */
export class OnlineClient {
  readonly kind = 'online';
  seat: PlayerId | null = null;
  private latest: (Snapshot & { version: number }) | null = null;
  private socket: SocketLike | null = null;
  private closed = false;
  private fresh = true;
  private retries = 0;
  private nextId = 1;
  private waiting = new Map<number, (message: ServerMessage) => void>();

  constructor(
    readonly room: string,
    private readonly token: string,
    private readonly handlers: OnlineHandlers,
    private readonly url: string = serverSocketUrl(),
    private readonly openSocket: SocketFactory = defaultSocket,
    /** The name to play under, if the game is still waiting in its lobby. */
    private readonly name?: string,
  ) {
    this.connect();
  }

  /** The latest state. The viewer is always this seat. */
  snapshot(): Snapshot | null {
    return this.latest;
  }

  get version(): number {
    return this.latest?.version ?? 0;
  }

  /** Sends an action. The result arrives as a new state, or as a rejection. */
  act(action: Action): void {
    this.send({ type: 'act', action, version: this.version });
  }

  explain(action: Action): Promise<string | null> {
    return this.request<'explained'>((id) => ({ type: 'explain', id, action })).then(
      (m) => m?.reason ?? null,
    );
  }

  previewLanes(action: Action): Promise<LaneOutcome[] | null> {
    return this.request<'previewed'>((id) => ({ type: 'preview', id, action })).then(
      (m) => m?.lanes ?? null,
    );
  }

  /** Leaves the game (it continues on the server; rejoin with the same seat token). */
  close(): void {
    this.closed = true;
    this.socket?.close();
    for (const resolve of this.waiting.values()) resolve({ type: 'error', message: 'Closed' });
    this.waiting.clear();
  }

  private connect(): void {
    this.handlers.onStatus(this.retries === 0 ? 'connecting' : 'reconnecting');
    const socket = this.openSocket(this.url);
    this.socket = socket;
    this.fresh = true;
    socket.onopen = () =>
      this.send({
        type: 'join',
        room: this.room,
        token: this.token,
        ...(this.name ? { name: this.name } : {}),
      });
    socket.onmessage = (event) => this.receive(String(event.data));
    socket.onclose = () => {
      if (this.socket !== socket || this.closed) return;
      // Dropped: try again, backing off up to 10 seconds.
      this.retries++;
      this.handlers.onStatus('reconnecting');
      setTimeout(() => !this.closed && this.connect(), Math.min(10_000, 500 * 2 ** this.retries));
    };
  }

  private receive(raw: string): void {
    let message: ServerMessage;
    try {
      message = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }
    switch (message.type) {
      case 'joined':
        this.seat = message.seat;
        this.retries = 0;
        this.handlers.onJoined(message.seat, message.names);
        this.handlers.onStatus('connected');
        break;
      case 'state': {
        const previous = this.latest?.view ?? null;
        this.latest = { version: message.version, view: message.view, legal: message.legal };
        const fresh = this.fresh;
        this.fresh = false;
        this.handlers.onState(message, fresh, previous);
        break;
      }
      case 'rejected':
        this.handlers.onRejected(message.error);
        break;
      case 'room':
        this.handlers.onRoom?.({
          names: message.names,
          joined: message.joined,
          started: message.started,
          settings: message.settings,
          clock: message.clock,
        });
        break;
      case 'explained':
      case 'previewed':
        this.waiting.get(message.id)?.(message);
        this.waiting.delete(message.id);
        break;
      case 'error':
        // Before joining, an error means the seat can't be taken: don't keep retrying.
        if (this.seat === null) {
          this.closed = true;
          this.handlers.onStatus('failed', message.message);
        }
        break;
    }
  }

  private send(message: ClientMessage): void {
    this.socket?.send(JSON.stringify(message));
  }

  /** Sends a request and resolves with its answer (null if the connection closes first). */
  private request<T extends 'explained' | 'previewed'>(
    build: (id: number) => ClientMessage,
  ): Promise<Extract<ServerMessage, { type: T }> | null> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.waiting.set(id, (m) =>
        resolve(m.type === 'error' ? null : (m as Extract<ServerMessage, { type: T }>)),
      );
      this.send(build(id));
    });
  }
}
