import type { PlayerId } from '@acg/engine';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Coin } from '../../components/icons/Coin';
import { HeartIcon } from '../../components/icons/Icons';
import { useGame } from '../store';
import styles from './Board.module.css';

/** Life total with floating +/- numbers when it changes. */
export function LifeBadge({
  player,
  life,
  large,
}: {
  player: PlayerId;
  life: number;
  large?: boolean;
}) {
  const all = useGame((s) => s.floating);
  const dismiss = useGame((s) => s.dismissFloating);
  const floating = all.filter((f) => f.player === player);
  return (
    <div className={`${styles.life} ${large ? styles.large : ''}`} aria-label={`${life} life`}>
      <HeartIcon className={styles.lifeIcon} />
      <span>{life}</span>
      <AnimatePresence>
        {floating.map((f) => (
          <motion.span
            key={f.id}
            className={`${styles.float} ${f.delta < 0 ? styles.floatLoss : styles.floatGain}`}
            initial={{ opacity: 0, y: 0, scale: 0.8 }}
            animate={{ opacity: [0, 1, 1, 0], y: -40, scale: 1.1 }}
            transition={{ duration: 1.4, ease: 'easeOut' }}
            onAnimationComplete={() => dismiss(f.id)}
          >
            {f.delta > 0 ? `+${f.delta}` : f.delta}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function CurrencyBadge({ amount }: { amount: number }) {
  return (
    <div className={styles.currency} aria-label={`${amount} currency`} title="Currency this turn">
      <Coin className={styles.currencyIcon} />
      <span>{amount}</span>
    </div>
  );
}

/** m:ss, rounded up so a clock shows 0:00 only once it has run out. */
export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** A player's time bank in a timed online game (nothing otherwise). Ticks while it runs. */
export function ClockBadge({ player }: { player: PlayerId }) {
  const clock = useGame((s) => s.online?.info?.clock ?? null);
  const infoAt = useGame((s) => s.online?.infoAt ?? 0);
  const running = clock?.running === player;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [running]);
  if (!clock) return null;
  const left = clock.remaining[player] - (running ? Math.max(0, now - infoAt) : 0);
  const low = left < 30_000;
  return (
    <div
      className={`${styles.clock} ${running ? styles.clockRunning : ''} ${low ? styles.clockLow : ''}`}
      role="timer"
      aria-label={`${formatClock(left)} left${running ? ', running' : ''}`}
      title={running ? 'Time left (running)' : 'Time left'}
    >
      <ClockIcon />
      <span className={styles.clockTime}>{formatClock(left)}</span>
    </div>
  );
}

function ClockIcon() {
  return (
    <svg className={styles.clockIcon} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
