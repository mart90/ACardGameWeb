import styles from './Coin.module.css';

/** The currency coin used across the UI: the coin from the top-left corner of Silver and Gold. */
export function Coin({ className }: { className?: string }) {
  return (
    <span className={className ? `${styles.coin} ${className}` : styles.coin} aria-hidden="true" />
  );
}
