import type { InstanceId } from '@acg/engine';
import { useEffect, useRef } from 'react';
import type { Helpers } from '../hooks';
import { GameCard } from './GameCard';
import { closeOnBackdrop, DialogInspector } from './Overlays';
import styles from './Overlays.module.css';

/** A modal list of the cards in a pile (discard, played, exile, a shop discard pile). */
export function PileViewer({
  h,
  title,
  ids,
  onClose,
  buyable,
  onBuy,
}: {
  h: Helpers;
  title: string;
  ids: InstanceId[];
  onClose(): void;
  buyable?: (iid: InstanceId) => boolean;
  onBuy?: (iid: InstanceId) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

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
      {ids.length === 0 ? (
        <p className={styles.muted}>Empty.</p>
      ) : (
        <div className={styles.cardGrid}>
          {[...ids].reverse().map((iid) => {
            const canBuy = buyable?.(iid) ?? false;
            return (
              <GameCard
                travels={false}
                key={iid}
                view={h.view}
                iid={iid}
                size="md"
                playable={canBuy}
                onClick={canBuy && onBuy ? () => onBuy(iid) : undefined}
              />
            );
          })}
        </div>
      )}
      <DialogInspector view={h.view} />
    </dialog>
  );
}
