import { CARD_LIBRARY, type InstanceId, type Tier } from '@acg/engine';
import { useEffect, useRef } from 'react';
import { Card } from '../../components/card/Card';
import type { Helpers } from '../hooks';
import { useGame } from '../store';
import { GameCard } from './GameCard';
import { closeOnBackdrop, DialogInspector } from './Overlays';
import styles from './Overlays.module.css';

/** Every card that goes into a shop pile at the start of a game, with how many copies. */
function poolOf(tier: Tier) {
  return CARD_LIBRARY.filter((def) => def.poolCopies > 0 && def.cost === tier);
}

/**
 * One shop pile: its discards (bought from with Free trade), and every card that's in it, so
 * you can see what the pile may still give you.
 */
export function ShopPileViewer({
  h,
  tier,
  onClose,
  buyable,
  onBuy,
}: {
  h: Helpers;
  tier: Tier;
  onClose(): void;
  buyable(iid: InstanceId): boolean;
  onBuy(iid: InstanceId): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const hover = useGame((s) => s.hover);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { view } = h;
  const discards = view.shopDiscards[tier];
  const pool = poolOf(tier);
  const total = pool.reduce((n, def) => n + def.poolCopies, 0);
  const title = `${tier}-cost shop pile`;

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      onClose={onClose}
      onClick={closeOnBackdrop}
      aria-label={title}
    >
      <header className={styles.dialogHead}>
        <h2>{title}</h2>
        <button type="button" className={styles.secondary} onClick={() => dialog.current?.close()}>
          Close
        </button>
      </header>

      <section className={styles.dialogSection} aria-label="Discarded">
        <h3>
          Discarded <span className={styles.muted}>· {discards.length}</span>
        </h3>
        {discards.length === 0 ? (
          <p className={styles.muted}>None yet.</p>
        ) : (
          <div className={styles.cardGrid}>
            {[...discards].reverse().map((iid) => {
              const canBuy = buyable(iid);
              return (
                <GameCard
                  travels={false}
                  key={iid}
                  view={view}
                  iid={iid}
                  size="md"
                  playable={canBuy}
                  onClick={canBuy ? () => onBuy(iid) : undefined}
                />
              );
            })}
          </div>
        )}
      </section>

      <section className={styles.dialogSection} aria-label="All cards in this pile">
        <h3>
          All cards in this pile <span className={styles.muted}>· {total}</span>
        </h3>
        <p className={styles.muted}>
          Shuffled in at the start of the game. {view.shopPileCounts[tier]} still face down.
        </p>
        <div className={styles.cardGrid}>
          {pool.map((def) => (
            <Card
              key={def.id}
              cardId={def.id}
              size="md"
              badge={def.poolCopies > 1 ? `×${def.poolCopies}` : undefined}
              onPointerEnter={() => hover({ defId: def.id })}
              onPointerLeave={() => hover(null)}
            />
          ))}
        </div>
      </section>
      <DialogInspector view={view} />
    </dialog>
  );
}
