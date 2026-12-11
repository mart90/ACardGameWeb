import { useState } from 'react';
import { Card, CardBack } from '../../components/card/Card';
import type { Helpers } from '../hooks';
import { usePicker } from '../picking';
import { useGame } from '../store';
import styles from './Board.module.css';
import { Fan } from './Fan';
import { GameCard } from './GameCard';
import { PileViewer } from './PileViewer';
import { Piles } from './Piles';
import { ClockBadge, LifeBadge } from './Status';

/**
 * The opponent's side, mirroring yours: identity and piles, their hand fanned top-centre (with
 * the cards you know about face up), and their leader and public shop.
 */
export function OpponentBar({ h, name }: { h: Helpers; name: string }) {
  const { view, them } = h;
  const theirs = view.players[them];
  const hover = useGame((s) => s.hover);
  const [showDiscard, setShowDiscard] = useState(false);
  const picker = usePicker(h);

  // While a decision reveals their hand (Spy, Scout, Plunder), it's shown face up in place, and
  // you pick from it there.
  const revealed = picker?.theirHand ?? [];
  // Otherwise known cards face up, the rest face down. Which position is which is meaningless
  // (you only know *what* is in their hand), so known cards simply come first.
  const known = revealed.length > 0 ? [] : theirs.knownHand.slice(0, theirs.handCount);
  const hidden = Math.max(0, theirs.handCount - known.length - revealed.length);
  const items = [
    ...revealed.map((iid) => ({
      key: `revealed-${iid}`,
      node: <GameCard view={view} iid={iid} size="sm" {...picker?.cardProps(iid)} />,
    })),
    ...known.map((defId, i) => ({
      key: `known-${i}-${defId}`,
      node: (
        <Card
          cardId={defId}
          size="sm"
          onPointerEnter={() => hover({ defId })}
          onPointerLeave={() => hover(null)}
        />
      ),
    })),
    ...Array.from({ length: hidden }, (_, i) => ({
      key: `hidden-${i}`,
      node: <CardBack size="sm" />,
    })),
  ];

  return (
    <section className={styles.opponent} aria-label="Opponent">
      <div className={styles.side}>
        <div className={styles.identity}>
          <span className={styles.name}>{name}</span>
          <LifeBadge player={them} life={theirs.life} large />
          <ClockBadge player={them} />
          <span className={styles.handCount}>
            {theirs.handCount} in hand{known.length > 0 && ` · ${known.length} known`}
          </span>
        </div>
        <Piles
          h={h}
          deckCount={theirs.deckCount}
          discard={theirs.discard}
          onOpenDiscard={() => setShowDiscard(true)}
        />
        {theirs.leader !== null && <GameCard view={view} iid={theirs.leader} size="xs" />}
      </div>

      <div className={styles.oppHand}>
        {theirs.handCount > 0 && (
          <Fan items={items} facing="away" lift={false} label={`${name}'s hand`} />
        )}
      </div>

      <div className={`${styles.side} ${styles.sideEnd}`}>
        <div className={styles.oppShop}>
          <span className={styles.oppShopLabel}>
            Their shop · level {view.players[them].shopLevel}
          </span>
          <div className={styles.oppShopCards}>
            {theirs.shop.map((iid) => (
              <GameCard key={iid} view={view} iid={iid} size="xs" />
            ))}
          </div>
        </div>
      </div>

      {showDiscard && (
        <PileViewer
          h={h}
          title={`${name}'s discard pile`}
          ids={theirs.discard}
          onClose={() => setShowDiscard(false)}
        />
      )}
    </section>
  );
}
