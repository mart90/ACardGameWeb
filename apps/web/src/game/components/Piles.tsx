import type { InstanceId } from '@acg/engine';
import { CardBack } from '../../components/card/Card';
import type { Helpers } from '../hooks';
import styles from './Board.module.css';
import { GameCard } from './GameCard';

/** A player's deck and discard pile, the same size for both players. */
export function Piles({
  h,
  deckCount,
  discard,
  onOpenDiscard,
}: {
  h: Helpers;
  deckCount: number;
  discard: InstanceId[];
  onOpenDiscard(): void;
}) {
  const top = discard.at(-1);
  return (
    <div className={styles.piles}>
      <div className={styles.pile} title={`${deckCount} cards in deck`}>
        <span className={styles.pileLabel}>Deck</span>
        {deckCount > 0 ? (
          <CardBack size="xs" count={deckCount} />
        ) : (
          <div className={styles.emptyPile}>0</div>
        )}
      </div>
      <button
        type="button"
        className={styles.pile}
        onClick={onOpenDiscard}
        aria-label={`Discard pile, ${discard.length} cards`}
      >
        <span className={styles.pileLabel}>Discard · {discard.length}</span>
        {top !== undefined ? (
          <GameCard view={h.view} iid={top} size="xs" />
        ) : (
          <div className={styles.emptyPile}>0</div>
        )}
      </button>
    </div>
  );
}
