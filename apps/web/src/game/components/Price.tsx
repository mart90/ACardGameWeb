import { Coin } from '../../components/icons/Coin';
import { HeartIcon } from '../../components/icons/Icons';
import styles from './Price.module.css';

/** An amount with its icon: a gold coin for currency, a heart for life. */
export function Price({
  amount,
  kind = 'currency',
}: {
  amount: number;
  kind?: 'currency' | 'life';
}) {
  return (
    <span className={`${styles.price} ${styles[kind]}`} aria-label={`${amount} ${kind}`}>
      {kind === 'life' ? <HeartIcon className={styles.icon} /> : <Coin />}
      <span aria-hidden="true">{amount}</span>
    </span>
  );
}
