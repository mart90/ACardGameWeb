import type { ClientMessage, ServerMessage } from './protocol';
import { ROOM_ID, type Room } from './room';

export interface Session {
  /** Handles one raw message from the client. */
  receive(raw: string): void;
  /** The connection closed. */
  close(): void;
}

export interface SessionOptions {
  /** Finds an open or saved room. */
  getRoom(id: string): Room | null;
  /** Called after every applied action (to save the game). */
  onChange?(room: Room): void;
  send(message: ServerMessage): void;
  /** Ends the connection (after a failed join). */
  disconnect(): void;
}

/**
 * One client connection, independent of the transport: a `join` with a seat token, then actions
 * for that seat. The WebSocket server wires this to sockets; tests can wire it to anything.
 */
export function createSession(options: SessionOptions): Session {
  const { send } = options;
  let seated: { room: Room; seat: 0 | 1; unsubscribe: () => void } | null = null;

  const join = (room: unknown, token: unknown, name: unknown) => {
    if (seated) return send({ type: 'error', message: 'Already seated' });
    const found = typeof room === 'string' && ROOM_ID.test(room) ? options.getRoom(room) : null;
    const seat = found && typeof token === 'string' ? found.seatFor(token) : null;
    if (!found || seat === null) {
      send({ type: 'error', message: 'No such game, or wrong seat token' });
      options.disconnect();
      return;
    }
    // Joining may start the game or rename the player; the other seat hears about it through
    // its listeners, this one gets everything below.
    const changed = found.join(seat, name);
    const offState = found.subscribe(seat, (update) => send({ type: 'state', ...update }));
    const offInfo = found.subscribeInfo((info) => send({ type: 'room', ...info }));
    seated = {
      room: found,
      seat,
      unsubscribe: () => {
        offState();
        offInfo();
      },
    };
    send({ type: 'joined', room: found.record.room, seat, names: found.record.names });
    send({ type: 'state', ...found.snapshot(seat), events: [], log: found.log(seat) });
    send({ type: 'room', ...found.info() });
    if (changed) options.onChange?.(found);
  };

  return {
    receive(raw) {
      let message: ClientMessage;
      try {
        message = JSON.parse(raw) as ClientMessage;
      } catch {
        send({ type: 'error', message: 'Messages must be JSON' });
        return;
      }
      if (message?.type === 'join') return join(message.room, message.token, message.name);
      if (!seated) return send({ type: 'error', message: 'Join a seat first' });

      const { room, seat } = seated;
      // Messages come from the network: anything malformed is rejected, never trusted.
      try {
        switch (message.type) {
          case 'act': {
            const result = room.act(seat, message.action, message.version);
            if (!result.ok) send({ type: 'rejected', version: room.version, error: result.error });
            else options.onChange?.(room);
            break;
          }
          case 'explain':
            send({ type: 'explained', id: message.id, reason: room.explain(seat, message.action) });
            break;
          case 'preview':
            send({
              type: 'previewed',
              id: message.id,
              lanes: room.previewLanes(seat, message.action),
            });
            break;
          default:
            send({ type: 'error', message: 'Unknown message type' });
        }
      } catch {
        if (message.type === 'act') {
          send({ type: 'rejected', version: room.version, error: 'Invalid action' });
        } else {
          send({ type: 'error', message: 'Invalid message' });
        }
      }
    },
    close() {
      seated?.unsubscribe();
      seated = null;
    },
  };
}
