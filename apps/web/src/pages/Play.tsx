import type { CreatedRoom } from '@acg/server/protocol';
import { useEffect, useState } from 'react';
import { Board } from '../game/components/Board';
import { useGame } from '../game/store';
import styles from './Play.module.css';

const JOIN_LINK = /^#\/join\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/;

/** The link that gives its holder a seat in an online game. */
export function inviteLink(room: string, token: string): string {
  return `${window.location.origin}${window.location.pathname}#/join/${room}/${token}`;
}

/** Game setup (hot-seat or online), then the game board. */
export function Play() {
  const client = useGame((s) => s.client);
  const leaveGame = useGame((s) => s.leaveGame);
  const joinOnline = useGame((s) => s.joinOnline);

  // Opening an invite link joins that seat. The token then leaves the address bar (the seat is
  // remembered, so the game can be rejoined from the lobby).
  useEffect(() => {
    const onHash = () => {
      const match = JOIN_LINK.exec(window.location.hash);
      if (!match) return;
      window.history.replaceState(null, '', '#/play');
      joinOnline(match[1]!, match[2]!);
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [joinOnline]);

  if (client) return <Board onExit={leaveGame} />;
  return (
    <div className={styles.setup}>
      <Setup />
      <OnlineSetup />
    </div>
  );
}

/** Create an online game and invite the opponent, or rejoin the last one. */
function OnlineSetup() {
  const settings = useGame((s) => s.settings);
  const createOnline = useGame((s) => s.createOnline);
  const joinOnline = useGame((s) => s.joinOnline);
  const saved = useGame((s) => s.savedOnline)();
  const [names, setNames] = useState<[string, string]>([settings.names[0], 'Opponent']);
  const [created, setCreated] = useState<CreatedRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    setError(null);
    try {
      setCreated(
        await createOnline([names[0].trim() || 'Player 1', names[1].trim() || 'Player 2']),
      );
    } catch {
      setError("Couldn't reach the game server. Is it running? (npm run server)");
    }
  };

  const invite = created
    ? inviteLink(created.room, created.tokens[1])
    : saved?.inviteToken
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
    <section className={styles.card} aria-labelledby="online-title">
      <h1 id="online-title">Online game</h1>
      <p className={styles.lead}>
        Create a game, send the invite link to your opponent, and play from separate screens.
      </p>

      {!created && (
        <>
          <div className={styles.fields}>
            {(['Your name', "Opponent's name"] as const).map((label, p) => (
              <label key={label} className={styles.field}>
                <span>{label}</span>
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
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => void create()}>
              Create online game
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
        </>
      )}

      {invite && (
        <div className={styles.invite}>
          <span className={styles.inviteLabel}>
            {created ? `Invite link for ${created.names[1]}` : 'Invite link for your last game'}
          </span>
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

      {created && (
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => joinOnline(created.room, created.tokens[0])}
          >
            Enter game
          </button>
        </div>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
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
