import { useEffect, useState } from 'react';
import { Board } from '../game/components/Board';
import { useGame } from '../game/store';
import styles from './Play.module.css';

const JOIN_LINK = /^#\/join\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/;

/** The link that gives its holder a seat in an online game. */
export function inviteLink(room: string, token: string): string {
  return `${window.location.origin}${window.location.pathname}#/join/${room}/${token}`;
}

const TIMER_TEXT =
  '5 minutes each, plus a minute at the end of each of your turns. However little is left, you ' +
  'get at least 30 seconds per turn and 10 per combat decision. Out of time: you pass in combat, ' +
  'otherwise your turn ends.';

/** Game setup (hot-seat or online), the online lobby, then the game board. */
export function Play() {
  const client = useGame((s) => s.client);
  const online = useGame((s) => s.online);
  const leaveGame = useGame((s) => s.leaveGame);
  const joinOnline = useGame((s) => s.joinOnline);
  const savedOnline = useGame((s) => s.savedOnline);
  const [invite, setInvite] = useState<{ room: string; token: string } | null>(null);

  // Opening an invite link asks for a name, then takes that seat. The token then leaves the
  // address bar (the seat is remembered, so the game can be rejoined). A seat this browser
  // already holds is rejoined right away.
  useEffect(() => {
    const onHash = () => {
      const match = JOIN_LINK.exec(window.location.hash);
      if (!match) return;
      window.history.replaceState(null, '', '#/play');
      const [room, token] = [match[1]!, match[2]!];
      const saved = savedOnline();
      if (saved?.room === room && saved.token === token) joinOnline(room, token);
      else setInvite({ room, token });
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [joinOnline, savedOnline]);

  if (client) {
    // Online, the lobby shows until both players are in.
    if (online && online.status !== 'failed' && !online.info?.started) {
      return (
        <div className={styles.setup}>
          <Lobby onLeave={leaveGame} />
        </div>
      );
    }
    return <Board onExit={leaveGame} />;
  }
  if (invite) {
    return (
      <div className={styles.setup}>
        <JoinInvite
          onJoin={(name) => {
            setInvite(null);
            joinOnline(invite.room, invite.token, undefined, name);
          }}
          onCancel={() => setInvite(null)}
        />
      </div>
    );
  }
  return (
    <div className={styles.setup}>
      <Setup />
      <OnlineSetup />
    </div>
  );
}

/**
 * Your name for online games, remembered as the first hot-seat name (left empty while that's
 * still the default, so the server's seat name is used).
 */
function useOnlineName(): [string, (name: string) => void, () => string] {
  const settings = useGame((s) => s.settings);
  const updateSettings = useGame((s) => s.updateSettings);
  const [name, setName] = useState(settings.names[0] === 'Player 1' ? '' : settings.names[0]);
  const commit = () => {
    const trimmed = name.trim();
    if (trimmed) updateSettings({ names: [trimmed, settings.names[1]] });
    return trimmed;
  };
  return [name, setName, commit];
}

function NameField({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange(name: string): void;
}) {
  return (
    <label className={styles.field}>
      <span>Your name</span>
      <input
        value={value}
        placeholder={placeholder}
        maxLength={20}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Create an online lobby, or rejoin the last online game. */
function OnlineSetup() {
  const createOnline = useGame((s) => s.createOnline);
  const joinOnline = useGame((s) => s.joinOnline);
  const saved = useGame((s) => s.savedOnline)();
  const [name, setName, commitName] = useOnlineName();
  const [timer, setTimer] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setError(null);
    setBusy(true);
    try {
      const created = await createOnline(commitName() || 'Player 1', timer);
      joinOnline(created.room, created.tokens[0]);
    } catch {
      setError("Couldn't reach the game server. Is it running? (npm run server)");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="online-title">
      <h1 id="online-title">Online game</h1>
      <p className={styles.lead}>
        Create a lobby and send the invite link to your opponent. The game starts when they join.
      </p>

      <div className={styles.fields}>
        <NameField value={name} placeholder="Player 1" onChange={setName} />
      </div>
      <label className={styles.toggle}>
        <input type="checkbox" checked={timer} onChange={(e) => setTimer(e.target.checked)} />
        <span>
          Timer
          <small>{TIMER_TEXT}</small>
        </span>
      </label>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          onClick={() => void create()}
        >
          Create lobby
        </button>
        {saved && (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => joinOnline(saved.room, saved.token)}
          >
            Rejoin last online game
          </button>
        )}
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

/** Waiting for the opponent: the invite link, who's here, and the settings. */
function Lobby({ onLeave }: { onLeave(): void }) {
  const online = useGame((s) => s.online)!;
  const seat = useGame((s) => s.viewer);
  const saved = useGame((s) => s.savedOnline)();
  const [copied, setCopied] = useState(false);
  const info = online.info;
  const invite =
    saved?.room === online.room && saved.inviteToken
      ? inviteLink(saved.room, saved.inviteToken)
      : null;

  const copy = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="lobby-title">
      <h1 id="lobby-title">Lobby</h1>
      {!info ? (
        <p className={styles.lead} role="status">
          {online.status === 'reconnecting' ? 'Reconnecting…' : 'Connecting to the game server…'}
        </p>
      ) : (
        <>
          <p className={styles.lead}>
            {invite
              ? 'Send this link to your opponent. The game starts when they join.'
              : 'The game starts when your opponent joins.'}
          </p>
          {invite && (
            <div className={styles.invite}>
              <span className={styles.inviteLabel}>Invite link</span>
              <div className={styles.inviteRow}>
                <input
                  readOnly
                  value={invite}
                  aria-label="Invite link"
                  onFocus={(e) => e.target.select()}
                />
                <button type="button" className={styles.secondary} onClick={() => void copy()}>
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
          <ul className={styles.players} aria-label="Players">
            {([0, 1] as const).map((p) => (
              <li key={p}>
                <span>
                  {info.names[p]}
                  {p === seat && ' (you)'}
                </span>
                <span className={info.joined[p] ? styles.here : styles.waiting}>
                  {info.joined[p] ? 'Here' : 'Waiting…'}
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.setting}>
            Timer: {info.settings.timer ? 'on' : 'off'}
            {info.settings.timer && <small>{TIMER_TEXT}</small>}
          </p>
        </>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onLeave}>
          Leave
        </button>
      </div>
    </section>
  );
}

/** Opened an invite link: pick a name, then take the seat. */
function JoinInvite({ onJoin, onCancel }: { onJoin(name: string): void; onCancel(): void }) {
  const [name, setName, commitName] = useOnlineName();
  return (
    <section className={styles.card} aria-labelledby="join-title">
      <h1 id="join-title">Join online game</h1>
      <p className={styles.lead}>You&apos;ve been invited to a game.</p>
      <div className={styles.fields}>
        <NameField value={name} placeholder="Player 2" onChange={setName} />
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => onJoin(commitName())}>
          Join game
        </button>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}

function Setup() {
  const settings = useGame((s) => s.settings);
  const updateSettings = useGame((s) => s.updateSettings);
  const startGame = useGame((s) => s.startGame);
  const resumeGame = useGame((s) => s.resumeGame);
  const hasSaved = useGame((s) => s.hasSavedGame)();
  const [names, setNames] = useState(settings.names);

  const start = () => {
    updateSettings({ names: [names[0].trim() || 'Player 1', names[1].trim() || 'Player 2'] });
    startGame();
  };

  return (
    <section className={styles.card} aria-labelledby="setup-title">
      <h1 id="setup-title">Hot-seat game</h1>
      <p className={styles.lead}>
        Two players, one device. The starting player is chosen at random.
      </p>

      <div className={styles.fields}>
        {([0, 1] as const).map((p) => (
          <label key={p} className={styles.field}>
            <span>Player {p + 1}</span>
            <input
              value={names[p]}
              maxLength={20}
              onChange={(e) => {
                const next = [...names] as [string, string];
                next[p] = e.target.value;
                setNames(next);
              }}
            />
          </label>
        ))}
      </div>

      <label className={styles.toggle}>
        <input
          type="checkbox"
          checked={settings.passDevice}
          onChange={(e) => updateSettings({ passDevice: e.target.checked })}
        />
        <span>
          Pass-the-device screen
          <small>Hides the board between moves. Turn off when testing alone.</small>
        </span>
      </label>
      <label className={styles.toggle}>
        <input
          type="checkbox"
          checked={!settings.muted}
          onChange={(e) => updateSettings({ muted: !e.target.checked })}
        />
        <span>Sound effects</span>
      </label>

      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={start}>
          New game
        </button>
        {hasSaved && (
          <button type="button" className={styles.secondary} onClick={() => resumeGame()}>
            Resume saved game
          </button>
        )}
      </div>
    </section>
  );
}
