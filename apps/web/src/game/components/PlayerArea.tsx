import { cardText } from '@acg/content';
import type { InstanceId } from '@acg/engine';
import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { RETURN_MS, SNAP_MS, useHandDrag, type CardDrag } from '../drag';
import type { Helpers } from '../hooks';
import { usePicker } from '../picking';
import { useGame } from '../store';
import styles from './Board.module.css';
import { Fan } from './Fan';
import { GameCard } from './GameCard';
import { PileViewer } from './PileViewer';
import { Piles } from './Piles';
import { ClockBadge, CurrencyBadge, LifeBadge } from './Status';

type Pile = 'discard' | 'played' | 'exile';

/** Your side: piles, your fanned hand, and your leader, life, currency and main button. */
export function PlayerArea({ h, name }: { h: Helpers; name: string }) {
  const { view, me } = h;
  const mine = view.players[me];
  const selected = useGame((s) => s.selected);
  const select = useGame((s) => s.select);
  const dispatch = useGame((s) => s.dispatch);
  const hover = useGame((s) => s.hover);
  const explainRefusal = useGame((s) => s.explainRefusal);
  const [pile, setPile] = useState<Pile | null>(null);
  const picker = usePicker(h);
  const hand = mine.hand ?? [];
  const areaRef = useRef<HTMLElement>(null);
  // Cards are dragged to play them, like clicking, when no decision or target choice is open.
  const { drag, onPointerDown } = useHandDrag(h, areaRef, !picker && !view.decision);

  const onHandClick = (iid: InstanceId) => {
    if (selected === iid) {
      select(null);
      return;
    }
    const plays = h.playsOf(iid);
    if (plays.length === 0) {
      explainRefusal({ type: 'playCard', player: me, iid }, "You can't play that now");
    } else if (plays.every((p) => p.target === undefined)) {
      dispatch(plays[0]!);
    } else {
      // Needs a target: highlight valid targets on the battlefield.
      select(iid);
    }
  };

  const combat = view.combat;
  let main: { label: string; hint?: string; action?: () => void };
  if (picker) main = picker.main;
  else if (view.decision) main = { label: 'Choosing…' };
  else if (h.can((a) => a.type === 'pass'))
    main = {
      label: 'Pass',
      hint: combat?.lastActionWasPass
        ? 'Your opponent passed: passing now resolves combat'
        : undefined,
      action: () => dispatch({ type: 'pass', player: me }),
    };
  else if (h.can((a) => a.type === 'endTurn'))
    main = { label: 'End turn', action: () => dispatch({ type: 'endTurn', player: me }) };
  else main = { label: 'Waiting…' };

  const pileIds: Record<Pile, InstanceId[]> = {
    discard: mine.discard,
    played: mine.played,
    exile: view.exile.filter((iid) => view.cards[iid]?.owner === me),
  };

  const items = hand.map((iid) => ({
    key: iid,
    node: (
      <DragHandle
        drag={drag?.iid === iid ? drag : null}
        draggable={!picker && !view.decision && h.playsOf(iid).length > 0}
        onPointerDown={(e) => onPointerDown(iid, e)}
      >
        <GameCard
          view={view}
          iid={iid}
          size="md"
          playable={h.playsOf(iid).length > 0 && selected === null}
          selected={selected === iid}
          dimmed={selected !== null && selected !== iid}
          onClick={() => onHandClick(iid)}
          inspectOnHover={false}
          dragStyle={drag?.iid === iid && drag.phase !== 'dropped' ? offsetStyle(drag) : {}}
          instantLayout={drag?.iid === iid && drag.phase === 'dropped'}
          {...picker?.cardProps(iid)}
        />
      </DragHandle>
    ),
  }));

  return (
    <section ref={areaRef} className={styles.playerArea} aria-label="Your area">
      <div className={styles.side}>
        <Piles
          h={h}
          deckCount={mine.deckCount}
          discard={mine.discard}
          onOpenDiscard={() => setPile('discard')}
        />
        <div className={styles.pileLinks}>
          <button type="button" onClick={() => setPile('played')}>
            Played this turn · {mine.played.length}
          </button>
          <button type="button" onClick={() => setPile('exile')}>
            Exiled · {pileIds.exile.length}
          </button>
        </div>
      </div>

      <div className={styles.hand}>
        {hand.length > 0 ? (
          <Fan
            items={items}
            label="Your hand"
            held={drag && drag.phase !== 'returning' ? drag.iid : null}
            front={drag?.phase === 'returning' ? drag.iid : null}
            onActiveChange={(key) => {
              const defId = key === null ? undefined : view.cards[key as InstanceId]?.defId;
              hover(defId === undefined ? null : { defId, iid: key as InstanceId });
            }}
          />
        ) : (
          <p className={styles.emptyHand}>Your hand is empty.</p>
        )}
      </div>

      <div className={`${styles.side} ${styles.sideEnd}`}>
        {mine.leader !== null && <GameCard view={view} iid={mine.leader} size="xs" />}
        <div className={styles.actions}>
          <div className={styles.identity}>
            <span className={styles.name}>{name}</span>
            <LifeBadge player={me} life={mine.life} large />
            <CurrencyBadge amount={mine.currency} />
            <ClockBadge player={me} />
            <span className={styles.handCount}>{hand.length} in hand</span>
          </div>
          <button
            type="button"
            className={styles.mainButton}
            disabled={!main.action}
            onClick={main.action}
            aria-describedby={main.hint ? 'main-hint' : undefined}
          >
            {main.label}
          </button>
          {main.hint && (
            <p id="main-hint" className={styles.mainHint}>
              {main.hint}
            </p>
          )}
          {selected !== null && (
            <p className={styles.mainHint}>
              Choose where to play {cardText(h.defIdOf(selected) ?? '').name} · Esc to cancel
            </p>
          )}
        </div>
      </div>

      {pile && (
        <PileViewer
          h={h}
          title={
            {
              discard: 'Your discard pile',
              played: 'Played this turn',
              exile: 'Your exiled cards',
            }[pile]
          }
          ids={pileIds[pile]}
          onClose={() => setPile(null)}
        />
      )}
    </section>
  );
}

/**
 * Moves a dragged card by its offset: it eases onto the pointer when picked up, then follows it at
 * once (the tilt eases), and slides home.
 */
function offsetStyle(drag: CardDrag): CSSProperties {
  return {
    translate: `${drag.dx}px ${drag.dy}px`,
    rotate: `${drag.tilt}deg`,
    transition:
      drag.phase === 'returning'
        ? `translate ${RETURN_MS}ms var(--ease-out), rotate ${RETURN_MS}ms var(--ease-out)`
        : drag.snap
          ? `translate ${SNAP_MS}ms ease-out, rotate 120ms ease-out`
          : 'rotate 120ms ease-out',
  };
}

/**
 * Takes presses on a hand card and styles it while it's dragged (see drag.ts). The card moves
 * inside GameCard (see dragStyle) except once dropped: then this moves it, so Motion measures the
 * card at the drop point and flies it on from there.
 */
function DragHandle({
  drag,
  draggable,
  onPointerDown,
  children,
}: {
  drag: CardDrag | null;
  draggable: boolean;
  onPointerDown(e: PointerEvent<HTMLDivElement>): void;
  children: ReactNode;
}) {
  return (
    <div
      className={`${styles.dragHandle} ${draggable ? styles.draggable : ''} ${
        drag?.phase === 'dragging' ? styles.dragging : ''
      } ${drag && drag.phase !== 'dragging' ? styles.settling : ''} ${drag?.valid ? styles.dragValid : ''}`}
      style={
        drag?.phase === 'dropped'
          ? { translate: `${drag.dx}px ${drag.dy}px`, rotate: `${drag.tilt}deg` }
          : undefined
      }
      onPointerDown={onPointerDown}
    >
      {children}
    </div>
  );
}
