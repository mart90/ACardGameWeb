import { describeEvent } from '@acg/content';
import {
  awaitingPlayer,
  createGame,
  eventsFor,
  type Action,
  type CombatState,
  type GameEvent,
  type GameState,
  type InstanceId,
  type LaneOutcome,
  type PlayerId,
  type PlayerState,
  type Tier,
} from '@acg/engine';
import type { CreatedRoom, CreateRoomRequest, RoomInfo } from '@acg/server/protocol';
import { create } from 'zustand';
import { HotSeatClient } from './client';
import { OnlineClient, type ConnectionStatus, type SocketFactory } from './online';
import { play, playForEvents, setMuted } from './sound';

export interface Settings {
  names: [string, string];
  /** Hide the board between players' moves, so you can't see each other's hands. */
  passDevice: boolean;
  muted: boolean;
}

export interface LogEntry {
  seq: number;
  /** The line as each player may read it (hidden cards are redacted per player). */
  text: [string | null, string | null];
}

export interface FloatingNumber {
  id: number;
  player: PlayerId;
  delta: number;
}

export interface Toast {
  id: number;
  text: string;
}

export interface CombatReport {
  attacker: PlayerId;
  outcomes: LaneOutcome[];
  /** Life the defender actually lost while combat resolved (lanes plus effects like Archer). */
  damage: number;
  /** Card ids of the creatures involved (they may have left play by now). */
  defIds: Record<InstanceId, string>;
}

/** What the inspector shows: a card id, plus the instance if it has live stats. */
export interface Inspect {
  defId: string;
  iid?: InstanceId;
}

/** An online game in progress (this browser's seat). */
export interface OnlineGame {
  room: string;
  status: ConnectionStatus;
  error?: string;
  /** From the server once joined. */
  names: [string, string] | null;
  /** The room (lobby, settings, clock), from the server once joined. */
  info: RoomInfo | null;
  /** When `info` arrived (Date.now()): its clock times are as of then. */
  infoAt: number;
}

/** The online game this browser created or joined last, so it can be resumed. */
export interface SavedOnline {
  room: string;
  token: string;
  /** The other seat's token, if this browser created the game (for its invite link). */
  inviteToken?: string;
}

interface SavedGame {
  state: GameState;
  viewer: PlayerId;
  revealed: boolean;
  log: LogEntry[];
  seq: number;
  lastSeen: [number, number];
  preferredTier: [Tier, Tier];
}

interface GameStore {
  settings: Settings;
  client: HotSeatClient | OnlineClient | null;
  /** Set while playing online. */
  online: OnlineGame | null;
  /** Bumped on every change to the (mutable) client, so snapshots recompute. */
  version: number;
  /** Whose screen is shown. In hot-seat, the player the game is waiting for; online, your seat. */
  viewer: PlayerId;
  /** False while the pass-device screen hides the board from the next player. */
  revealed: boolean;
  log: LogEntry[];
  seq: number;
  /** Log position each player had seen when they last had the device. */
  lastSeen: [number, number];
  /** Preferred refresh pile per player; follows upgrades when set to the highest pile. */
  preferredTier: [Tier, Tier];
  /** A card in hand waiting for a target (blocker or attachment). */
  selected: InstanceId | null;
  /** Cards or options picked so far for the pending decision, when it's answered on the board. */
  picked: (InstanceId | string)[];
  hovered: Inspect | null;
  floating: FloatingNumber[];
  toasts: Toast[];
  combatReport: CombatReport | null;

  updateSettings(patch: Partial<Settings>): void;
  startGame(seed?: number): void;
  resumeGame(): boolean;
  hasSavedGame(): boolean;
  /**
   * Creates an online game on the server, waiting in a lobby for the opponent. This browser takes
   * the first seat (join it with joinOnline).
   */
  createOnline(name: string, timer: boolean): Promise<CreatedRoom>;
  /** Joins (or rejoins) an online game with a seat token. */
  joinOnline(
    room: string,
    token: string,
    connection?: { url?: string; socket?: SocketFactory },
    /** The name to play under, if the game is still waiting in its lobby. */
    name?: string,
  ): void;
  savedOnline(): SavedOnline | null;
  leaveGame(): void;
  dispatch(action: Action): boolean;
  /** Why an action isn't allowed (asks the server when online). */
  explain(action: Action): Promise<string | null>;
  /** Asks why an action isn't allowed and shows the answer as a toast. */
  explainRefusal(action: Action, fallback: string): void;
  /** Lane outcomes after playing a card on a target, for hover previews. */
  previewLanes(action: Action): Promise<LaneOutcome[] | null>;
  confirmReveal(): void;
  select(iid: InstanceId | null): void;
  setPicked(picked: (InstanceId | string)[]): void;
  hover(inspect: Inspect | null): void;
  setPreferredTier(p: PlayerId, tier: Tier): void;
  toast(text: string): void;
  dismissToast(id: number): void;
  dismissFloating(id: number): void;
  dismissReport(): void;
}

const SETTINGS_KEY = 'acg.settings.v1';
const SAVE_KEY = 'acg.hotseat.v1';
const ONLINE_KEY = 'acg.online.v1';

function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function store(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode); the game still works, it just isn't saved.
  }
}

const DEFAULT_SETTINGS: Settings = {
  names: ['Player 1', 'Player 2'],
  passDevice: true,
  muted: false,
};

let nextId = 1;

/** The player names to show: the server's online, the settings' in hot-seat. */
export const selectNames = (s: GameStore): [string, string] => s.online?.names ?? s.settings.names;

function logEntries(
  events: GameEvent[],
  before: GameState,
  after: GameState,
  names: [string, string],
  seq: number,
): LogEntry[] {
  const defIdOf = (iid: InstanceId) => after.cards[iid]?.defId ?? before.cards[iid]?.defId;
  return events.map((e, i) => ({
    seq: seq + i + 1,
    text: ([0, 1] as const).map((viewer) =>
      describeEvent(eventsFor([e], viewer)[0]!, { playerName: (p) => names[p], defIdOf }),
    ) as [string | null, string | null],
  }));
}

/** A refresh preference set to the highest pile follows the shop up when it's upgraded. */
function followUpgrades(preferred: [Tier, Tier], events: GameEvent[]): [Tier, Tier] {
  const next = [...preferred] as [Tier, Tier];
  for (const e of events) {
    if (e.type === 'shopUpgraded' && next[e.player] === e.level - 1) next[e.player] = e.level;
  }
  return next;
}

function floatingFrom(events: GameEvent[]): FloatingNumber[] {
  return events.flatMap((e) =>
    e.type === 'lifeChanged' ? [{ id: nextId++, player: e.player, delta: e.delta }] : [],
  );
}

/**
 * A summary of combat if it resolved in these events. Works from public information only (lane
 * outcomes, life changes, creatures in play), so it's the same from either seat.
 */
function combatReportFrom(
  events: GameEvent[],
  defIdOf: (iid: InstanceId) => string | undefined,
  combatBefore: CombatState | null,
  turnPlayer: PlayerId,
): CombatReport | null {
  const lanes = events.flatMap((e) => (e.type === 'laneResolved' ? [e.outcome] : []));
  if (lanes.length === 0 && !events.some((e) => e.type === 'combatEnded')) return null;
  const defIds: Record<InstanceId, string> = {};
  for (const o of lanes) {
    for (const iid of [o.attacker, ...o.blockers]) {
      const defId = defIdOf(iid);
      if (defId) defIds[iid] = defId;
    }
  }
  const defender = combatBefore?.defender;
  const damage = events.reduce(
    (n, e) => (e.type === 'lifeChanged' && e.player === defender && e.delta < 0 ? n - e.delta : n),
    0,
  );
  return { attacker: combatBefore?.attacker ?? turnPlayer, outcomes: lanes, damage, defIds };
}

/** Fresh per-game UI state. */
const reset = (): Pick<
  GameStore,
  'selected' | 'picked' | 'hovered' | 'floating' | 'combatReport'
> => ({ selected: null, picked: [], hovered: null, floating: [], combatReport: null });

export const useGame = create<GameStore>((set, get) => {
  const initialSettings = { ...DEFAULT_SETTINGS, ...load<Settings>(SETTINGS_KEY) };
  setMuted(initialSettings.muted);

  const save = () => {
    const s = get();
    if (!(s.client instanceof HotSeatClient)) return;
    const saved: SavedGame = {
      state: s.client.state,
      viewer: s.viewer,
      revealed: s.revealed,
      log: s.log.slice(-500),
      seq: s.seq,
      lastSeen: s.lastSeen,
      preferredTier: s.preferredTier,
    };
    store(SAVE_KEY, s.client.state.status.kind === 'finished' ? null : saved);
  };

  const closeOnline = () => {
    const { client } = get();
    if (client instanceof OnlineClient) client.close();
  };

  return {
    settings: initialSettings,
    client: null,
    online: null,
    version: 0,
    viewer: 0,
    revealed: false,
    log: [],
    seq: 0,
    lastSeen: [0, 0],
    preferredTier: [2, 2],
    toasts: [],
    ...reset(),

    updateSettings(patch) {
      const settings = { ...get().settings, ...patch };
      setMuted(settings.muted);
      store(SETTINGS_KEY, settings);
      set({ settings });
    },

    startGame(seed) {
      closeOnline();
      const { state, events } = createGame({
        seed: seed ?? Math.floor(Math.random() * 2 ** 31),
      });
      const viewer = awaitingPlayer(state)!;
      const log = logEntries(events, state, state, get().settings.names, 0);
      set({
        client: new HotSeatClient(state),
        online: null,
        version: get().version + 1,
        viewer,
        revealed: !get().settings.passDevice,
        log,
        seq: log.length,
        lastSeen: [0, 0],
        preferredTier: [2, 2],
        ...reset(),
      });
      play('turn');
      save();
    },

    hasSavedGame: () => load<SavedGame>(SAVE_KEY) !== null,

    resumeGame() {
      const saved = load<SavedGame>(SAVE_KEY);
      if (!saved) return false;
      closeOnline();
      // Games saved before turn summaries existed.
      for (const p of saved.state.players as Partial<PlayerState>[]) {
        p.bought ??= [];
        p.lastTurn ??= null;
      }
      set({
        client: new HotSeatClient(saved.state),
        online: null,
        version: get().version + 1,
        viewer: saved.viewer,
        // Whoever picks the device up again may not be the player to move.
        revealed: !get().settings.passDevice,
        log: saved.log,
        seq: saved.seq,
        lastSeen: saved.lastSeen,
        preferredTier: saved.preferredTier,
        ...reset(),
      });
      return true;
    },

    async createOnline(name, timer) {
      const body: CreateRoomRequest = { names: [name, 'Player 2'], lobby: true, timer };
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`The game server answered ${res.status}`);
      const created = (await res.json()) as CreatedRoom;
      const saved: SavedOnline = {
        room: created.room,
        token: created.tokens[0],
        inviteToken: created.tokens[1],
      };
      store(ONLINE_KEY, saved);
      return created;
    },

    savedOnline: () => load<SavedOnline>(ONLINE_KEY),

    joinOnline(room, token, connection, name) {
      closeOnline();
      // Remember the seat, keeping the invite link if this is the game this browser created.
      const previous = load<SavedOnline>(ONLINE_KEY);
      store(ONLINE_KEY, {
        room,
        token,
        ...(previous?.room === room && previous.token === token && previous.inviteToken
          ? { inviteToken: previous.inviteToken }
          : {}),
      } satisfies SavedOnline);

      const setOnline = (patch: Partial<OnlineGame>) => {
        const online = get().online;
        if (online?.room === room) set({ online: { ...online, ...patch } });
      };
      const client = new OnlineClient(
        room,
        token,
        {
          onJoined: (seat, names) => {
            set({ viewer: seat });
            setOnline({ names });
          },
          onStatus: (status, error) => setOnline({ status, ...(error ? { error } : {}) }),
          onRoom: (info) => setOnline({ info, infoAt: Date.now(), names: info.names }),
          onRejected: (error) => {
            play('error');
            get().toast(error);
          },
          onState: (message, fresh, previous) => {
            const s = get();
            if (s.client !== client) return;
            const seat = client.seat ?? s.viewer;
            const lines = message.log.map((line, i): LogEntry => ({
              seq: (fresh ? 0 : s.seq) + i + 1,
              text: seat === 0 ? [line, null] : [null, line],
            }));
            const log = fresh ? lines : [...s.log, ...lines];
            const seq = fresh ? lines.length : s.seq + lines.length;
            const lastSeen = [...s.lastSeen] as [number, number];
            lastSeen[seat] = seq;
            if (fresh) {
              set({ version: s.version + 1, viewer: seat, log, seq, lastSeen });
              return;
            }
            const cards = { ...previous?.cards, ...message.view.cards };
            playForEvents(message.events);
            set({
              version: s.version + 1,
              viewer: seat,
              log,
              seq,
              lastSeen,
              preferredTier: followUpgrades(s.preferredTier, message.events),
              selected: null,
              picked: [],
              floating: [...s.floating, ...floatingFrom(message.events)],
              combatReport:
                combatReportFrom(
                  message.events,
                  (iid) => cards[iid]?.defId,
                  previous?.combat ?? null,
                  previous?.turnPlayer ?? message.view.turnPlayer,
                ) ?? s.combatReport,
            });
          },
        },
        connection?.url,
        connection?.socket,
        name,
      );
      set({
        client,
        online: { room, status: 'connecting', names: null, info: null, infoAt: 0 },
        version: get().version + 1,
        // Online there's no device to pass: each player has their own screen.
        revealed: true,
        log: [],
        seq: 0,
        lastSeen: [0, 0],
        preferredTier: [2, 2],
        ...reset(),
      });
    },

    leaveGame() {
      closeOnline();
      set({ client: null, online: null, ...reset() });
    },

    dispatch(action) {
      const s = get();
      if (s.client instanceof OnlineClient) {
        // The result arrives from the server as a new state (or a rejection toast).
        s.client.act(action);
        return true;
      }
      if (!s.client) return false;
      const result = s.client.dispatch(action);
      if (!result.ok) {
        play('error');
        get().toast(result.error);
        return false;
      }
      const { events, before, after } = result;
      const entries = logEntries(events, before, after, s.settings.names, s.seq);
      const seq = s.seq + entries.length;

      // Hot-seat: the screen follows whoever the game is waiting for.
      let { viewer, revealed } = s;
      const next = awaitingPlayer(after);
      if (next !== null && next !== viewer) {
        viewer = next;
        revealed = !s.settings.passDevice;
      }
      const lastSeen = [...s.lastSeen] as [number, number];
      if (revealed) lastSeen[viewer] = seq;

      playForEvents(events);
      set({
        version: s.version + 1,
        log: [...s.log, ...entries],
        seq,
        viewer,
        revealed: after.status.kind === 'finished' ? true : revealed,
        lastSeen,
        preferredTier: followUpgrades(s.preferredTier, events),
        selected: null,
        picked: [],
        floating: [...s.floating, ...floatingFrom(events)],
        combatReport:
          combatReportFrom(
            events,
            (iid) => before.cards[iid]?.defId ?? after.cards[iid]?.defId,
            before.combat,
            before.turnPlayer,
          ) ?? s.combatReport,
      });
      save();
      return true;
    },

    async explain(action) {
      const { client } = get();
      if (!client) return null;
      return client instanceof OnlineClient ? client.explain(action) : client.explain(action);
    },

    explainRefusal(action, fallback) {
      void get()
        .explain(action)
        .then((reason) => get().toast(reason ?? fallback));
    },

    async previewLanes(action) {
      const { client, viewer } = get();
      if (!client) return null;
      if (client instanceof OnlineClient) return client.previewLanes(action);
      return client.preview(action, viewer)?.derived.lanes ?? null;
    },

    confirmReveal() {
      const s = get();
      const lastSeen = [...s.lastSeen] as [number, number];
      lastSeen[s.viewer] = s.seq;
      set({ revealed: true, lastSeen });
      save();
    },

    select: (iid) => set({ selected: iid }),
    setPicked: (picked) => set({ picked }),
    hover: (inspect) => set({ hovered: inspect }),

    setPreferredTier(p, tier) {
      const preferredTier = [...get().preferredTier] as [Tier, Tier];
      preferredTier[p] = tier;
      set({ preferredTier });
      save();
    },

    toast(text) {
      set({ toasts: [...get().toasts.slice(-2), { id: nextId++, text }] });
    },
    dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    dismissFloating: (id) => set({ floating: get().floating.filter((f) => f.id !== id) }),
    dismissReport: () => set({ combatReport: null }),
  };
});
