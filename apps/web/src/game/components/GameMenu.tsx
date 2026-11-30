import { useEffect, useRef } from 'react';
import { useGame } from '../store';
import styles from './GameMenu.module.css';

/**
 * Log button plus a cog that opens the game menu (sound, pass screen, concede, exit).
 * Esc also opens and closes the menu (see Board).
 */
export function GameMenu({
  open,
  onOpenChange,
  logOpen,
  onToggleLog,
  onConcede,
  onExit,
  canConcede,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  logOpen: boolean;
  onToggleLog(): void;
  onConcede(): void;
  onExit(): void;
  canConcede: boolean;
}) {
  const settings = useGame((s) => s.settings);
  const updateSettings = useGame((s) => s.updateSettings);
  const root = useRef<HTMLDivElement>(null);

  // Close when clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) onOpenChange(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open, onOpenChange]);

  return (
    <div className={styles.root} ref={root}>
      <button
        type="button"
        className={styles.iconButton}
        aria-pressed={logOpen}
        onClick={onToggleLog}
        title="Game log"
      >
        Log
      </button>
      <button
        type="button"
        className={styles.iconButton}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Game menu"
        title="Menu (Esc)"
        onClick={() => onOpenChange(!open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.cog}>
          <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" />
          <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5a7.5 7.5 0 0 0-2.6 1.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z" />
        </svg>
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={!settings.muted}
            onClick={() => updateSettings({ muted: !settings.muted })}
          >
            Sound <span>{settings.muted ? 'off' : 'on'}</span>
          </button>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={settings.passDevice}
            onClick={() => updateSettings({ passDevice: !settings.passDevice })}
            title="Hide the board between players' moves"
          >
            Pass screen <span>{settings.passDevice ? 'on' : 'off'}</span>
          </button>
          <hr />
          <button
            type="button"
            role="menuitem"
            disabled={!canConcede}
            onClick={() => {
              onOpenChange(false);
              onConcede();
            }}
          >
            Concede
          </button>
          <button type="button" role="menuitem" onClick={onExit}>
            Exit to setup
          </button>
        </div>
      )}
    </div>
  );
}
