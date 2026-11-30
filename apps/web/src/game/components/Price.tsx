import { CoinIcon, HeartIcon } from '../../components/icons/Icons';
import styles from './Price.module.css';

/** An amount with its icon: a gold coin for currency, a heart for life. */
export function Price({
  amount,
  kind = 'currency',
}: {
  amount: number;
  kind?: 'currency' | 'life';
}) {
  const Icon = kind === 'life' ? HeartIcon : CoinIcon;
  return (
    <span className={`${styles.price} ${styles[kind]}`} aria-label={`${amount} ${kind}`}>
      <Icon className={styles.icon} />
      <span aria-hidden="true">{amount}</span>
    </span>
  );
}
