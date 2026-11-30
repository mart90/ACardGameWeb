import type { PlayerId } from '@acg/engine';
import { AnimatePresence, motion } from 'motion/react';
import { CoinIcon, HeartIcon } from '../../components/icons/Icons';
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
      <CoinIcon className={styles.currencyIcon} />
      <span>{amount}</span>
    </div>
  );
}
