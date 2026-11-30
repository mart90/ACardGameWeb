import { LayoutGroup } from 'motion/react';
import { useEffect, useState } from 'react';
import { useHelpers } from '../hooks';
import { decisionLayout } from '../picking';
import { selectNames, useGame } from '../store';
import { Battlefield } from './Battlefield';
import styles from './Board.module.css';
import { DecisionDialog } from './DecisionDialog';
import { GameMenu } from './GameMenu';
import { Market } from './Market';
import { OpponentBar } from './OpponentBar';
import { CombatReport, GameInspector, GameOver, LogDrawer, PassDevice, Toasts } from './Overlays';
import { PlayerArea } from './PlayerArea';

/** The hot-seat game screen. Everything is drawn from the current viewer's perspective. */
export function Board({ onExit }: { onExit(): void }) {
  const h = useHelpers();
  const names = useGame(selectNames);
  const online = useGame((s) => s.online);
  const revealed = useGame((s) => s.revealed);
  const select = useGame((s) => s.select);
  const dispatch = useGame((s) => s.dispatch);
  const startGame = useGame((s) => s.startGame);
  const [showLog, setShowLog] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Esc cancels targeting first; otherwise it opens and closes the game menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (useGame.getState().selected !== null) select(null);
      else setMenuOpen((open) => !open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);

  // Online, before the first state arrives (or if the seat can't be taken).
  if (!h) {
    if (!online) return null;
    return (
      <div className={styles.connecting}>
        {online.status === 'failed' ? (
          <>
            <p>Couldn&apos;t join this game: {online.error ?? 'the server refused'}.</p>
            <button type="button" className={styles.mainButton} onClick={onExit}>
              Back
            </button>
          </>
        ) : (
          <p>Connecting to the game server…</p>
        )}
      </div>
    );
  }
  const { view, me } = h;
  const opponentName = names[h.them];

  // Behind the pass-device screen, render nothing of the next player's hand.
  if (!revealed) return <PassDevice view={view} names={names} />;

  const concede = () => {
    if (window.confirm(`${names[me]}: concede this game?`)) {
      dispatch({ type: 'concede', player: me });
    }
  };

  const menu = (
    <GameMenu
      open={menuOpen}
      onOpenChange={setMenuOpen}
      logOpen={showLog}
      onToggleLog={() => setShowLog((v) => !v)}
      onConcede={concede}
      onExit={onExit}
      canConcede={view.status.kind !== 'finished'}
    />
  );

  return (
    <div className={styles.board}>
      <LayoutGroup>
        <OpponentBar h={h} name={opponentName} />
        <div className={styles.middle}>
          <Battlefield h={h} corner={menu} />
          <Market h={h} />
        </div>
        <PlayerArea h={h} name={names[me]} />
      </LayoutGroup>

      <GameInspector view={view} />
      {view.decision && decisionLayout(view)?.inPlace === false && (
        <DecisionDialog key={view.decision.id} h={h} />
      )}
      <CombatReport names={names} />
      <Toasts />
      {showLog && <LogDrawer viewer={me} onClose={() => setShowLog(false)} />}
      {online && online.status !== 'connected' && (
        <div className={styles.connection} role="status">
          {online.status === 'failed'
            ? `Disconnected: ${online.error ?? 'the server refused'}`
            : 'Connection lost. Reconnecting…'}
        </div>
      )}
      <GameOver
        view={view}
        names={names}
        // Online, a new game is set up from the lobby.
        onNewGame={online ? onExit : () => startGame()}
        onExit={onExit}
      />
    </div>
  );
}
