import { cardText, glossaryFor } from '@acg/content';
import { getCardDef, type GameView, type PlayerId } from '@acg/engine';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, type MouseEvent } from 'react';
import { Card } from '../../components/card/Card';
import { useGame } from '../store';
import styles from './Overlays.module.css';

/** Hides the board between hot-seat moves, and summarises what happened since you last looked. */
export function PassDevice({ view, names }: { view: GameView; names: [string, string] }) {
  const viewer = view.viewer;
  const confirm = useGame((s) => s.confirmReveal);
  const log = useGame((s) => s.log);
  const lastSeen = useGame((s) => s.lastSeen[viewer]);
  const recent = log
    .filter((e) => e.seq > lastSeen)
    .map((e) => e.text[viewer])
    .filter((t): t is string => t !== null)
    .slice(-12);

  let reason = 'Your turn.';
  if (view.decision) reason = 'You have a choice to make.';
  else if (view.combat && view.combat.defender === viewer)
    reason = `${names[view.combat.attacker]} is attacking you. Respond or pass.`;
  else if (view.combat) reason = 'Your opponent responded. Your move in combat.';

  return (
    <div className={`${styles.scrim} ${styles.opaque}`}>
      <section
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pass-title"
      >
        <p className={styles.kicker}>Pass the device</p>
        <h2 id="pass-title">{names[viewer]}</h2>
        <p>{reason}</p>
        {recent.length > 0 && (
          <div>
            <span className={styles.label}>Since you last looked</span>
            <ul className={styles.recent}>
              {recent.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={confirm} autoFocus>
            Show {names[viewer]}&apos;s cards
          </button>
        </div>
      </section>
    </div>
  );
}

const END_TEXT: Record<string, string> = {
  life: 'Their opponent ran out of life.',
  concede: 'Their opponent conceded.',
  alternateWin: 'A special victory!',
};

export function GameOver({
  view,
  names,
  onNewGame,
  onExit,
}: {
  view: GameView;
  names: [string, string];
  onNewGame(): void;
  onExit(): void;
}) {
  if (view.status.kind !== 'finished') return null;
  return (
    <div className={styles.scrim}>
      <motion.section
        className={`${styles.panel} ${styles.center}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="over-title"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
      >
        <p className={styles.kicker}>Game over</p>
        <h2 id="over-title" className={styles.big}>
          {names[view.status.winner]} wins
        </h2>
        <p>{END_TEXT[view.status.reason]}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onNewGame}>
            New game
          </button>
          <button type="button" className={styles.secondary} onClick={onExit}>
            Back to setup
          </button>
        </div>
      </motion.section>
    </div>
  );
}

/** Shows how each lane resolved, right after combat. */
export function CombatReport({ names }: { names: [string, string] }) {
  const report = useGame((s) => s.combatReport);
  const dismiss = useGame((s) => s.dismissReport);
  useEffect(() => {
    if (!report) return;
    const t = setTimeout(dismiss, 6000);
    return () => clearTimeout(t);
  }, [report, dismiss]);

  const laneTotal = report?.outcomes.reduce((n, o) => n + o.damage, 0) ?? 0;
  const total = report?.damage ?? 0;
  const nameOf = (iid: number) => cardText(report?.defIds[iid] ?? '').name || 'A unit';
  return (
    <AnimatePresence>
      {report && (
        <motion.button
          type="button"
          className={styles.report}
          onClick={dismiss}
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          aria-live="polite"
        >
          <strong>
            Combat: {names[report.attacker]} dealt {total} damage
          </strong>
          <ul>
            {report.outcomes.map((o) => (
              <li key={o.attacker}>
                {nameOf(o.attacker)}:{' '}
                {o.prevented
                  ? 'prevented'
                  : o.blocked
                    ? o.damage > 0
                      ? `blocked, overwhelms for ${o.damage}`
                      : `blocked by ${o.blockers.map(nameOf).join(' + ')}`
                    : `${o.damage} damage`}
              </li>
            ))}
            {report.outcomes.length === 0 && <li>No attacking units.</li>}
            {total !== laneTotal && <li>Other effects: {total - laneTotal} damage</li>}
          </ul>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  useEffect(() => {
    if (toasts.length === 0) return;
    const t = setTimeout(() => dismiss(toasts[0]!.id), 3500);
    return () => clearTimeout(t);
  }, [toasts, dismiss]);
  return (
    <div className={styles.toasts} role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            className={styles.toast}
            onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function LogDrawer({ viewer, onClose }: { viewer: PlayerId; onClose(): void }) {
  const log = useGame((s) => s.log);
  const end = useRef<HTMLLIElement>(null);
  // A block body: newer browsers return a promise from scrollIntoView, and an effect must
  // return nothing or a cleanup function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [log.length]);
  const lines = log.filter((e) => e.text[viewer] !== null);
  return (
    <aside className={styles.drawer} aria-label="Game log">
      <header className={styles.dialogHead}>
        <h2>Log</h2>
        <button type="button" className={styles.secondary} onClick={onClose}>
          Close
        </button>
      </header>
      <ol className={styles.log}>
        {lines.map((e) => (
          <li key={e.seq} className={e.text[viewer]!.startsWith('—') ? styles.logTurn : undefined}>
            {e.text[viewer]}
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
    </aside>
  );
}

/** Large view of the hovered card, with live stats and its glossary entries. */
export function GameInspector({
  view,
  inDialog = false,
}: {
  view: GameView;
  /** Shown over a modal dialog (see DialogInspector), rather than on the board. */
  inDialog?: boolean;
}) {
  const hovered = useGame((s) => s.hovered);
  if (!hovered) return null;
  const stats = hovered.iid !== undefined ? view.derived.creatures[hovered.iid] : undefined;
  const cost = hovered.iid !== undefined ? view.derived.costs[hovered.iid] : undefined;
  const def = getCardDef(hovered.defId);
  const glossary = glossaryFor(def, cardText(hovered.defId).text);
  return (
    <div
      className={`${styles.inspector} ${inDialog ? '' : styles.boardInspector}`}
      aria-hidden="true"
    >
      <Card
        cardId={hovered.defId}
        size="lg"
        power={stats?.power}
        defense={stats?.defense}
        cost={cost ?? undefined}
        value={hovered.iid !== undefined ? view.derived.currencyValues[hovered.iid] : undefined}
      />
      {glossary.length > 0 && (
        <dl className={styles.glossary}>
          {glossary.map((g) => (
            <div key={g.id}>
              <dt>{g.term}</dt>
              <dd>{g.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/**
 * The large card view for a modal dialog, which covers the board's own (that one hides while a
 * dialog is open).
 */
export function DialogInspector({ view }: { view: GameView }) {
  const hover = useGame((s) => s.hover);
  // A card hovered when the dialog closed isn't under the pointer any more.
  useEffect(() => () => hover(null), [hover]);
  return <GameInspector view={view} inDialog />;
}

/** Closes a modal dialog when its backdrop (anywhere outside the dialog) is clicked. */
export function closeOnBackdrop(e: MouseEvent<HTMLDialogElement>) {
  const dialog = e.currentTarget;
  // Backdrop clicks land on the dialog itself, as do clicks on its padding: tell them apart.
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  const inside =
    e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (!inside) dialog.close();
}
