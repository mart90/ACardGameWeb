import type { GameView, InstanceId } from '@acg/engine';
import { motion } from 'motion/react';
import type { CSSProperties, MouseEventHandler } from 'react';
import { Card, CardBack, type CardSize } from '../../components/card/Card';
import { DROP_TARGET_ATTR } from '../drag';
import { useGame } from '../store';

export interface GameCardProps {
  view: GameView;
  iid: InstanceId;
  size: CardSize;
  onClick?: MouseEventHandler;
  onHoverChange?: (hovering: boolean) => void;
  playable?: boolean;
  selected?: boolean;
  targetable?: boolean;
  dimmed?: boolean;
  badge?: string;
  /**
   * Animate this card between zones (default). Turn off for copies shown in dialogs: a layout
   * id may only be on screen once, or Motion hides one of them.
   */
  travels?: boolean;
  /**
   * Show the card in the inspector while the pointer is over it (default). Your hand turns this
   * off: it decides which card the pointer is on itself (see Fan).
   */
  inspectOnHover?: boolean;
  /** A dragged hand card can be dropped here (see drag.ts). */
  dropTarget?: boolean;
  /**
   * Your hand passes this (even empty) to move the card while it's dragged (see drag.ts). It
   * applies inside the element Motion tracks, so Motion doesn't see the card move: otherwise it
   * animates the card back to where it was on every update.
   */
  dragStyle?: CSSProperties;
  /** Jump to a new layout instead of animating there: a dragged card put down where it was dropped. */
  instantLayout?: boolean;
}

/**
 * A card instance on the board: live stats and costs come from the view, hovering feeds the
 * inspector, and the shared layout id lets Motion animate the card between zones.
 */
export function GameCard({
  view,
  iid,
  size,
  onClick,
  onHoverChange,
  badge,
  travels = true,
  inspectOnHover = true,
  dropTarget = false,
  dragStyle,
  instantLayout = false,
  ...states
}: GameCardProps) {
  const hover = useGame((s) => s.hover);
  const card = view.cards[iid];
  if (!card) return <CardBack size={size} />;
  const stats = view.derived.creatures[iid];
  const cost = view.derived.costs[iid];
  const counters = card.counters ? `${card.counters}` : undefined;

  const face = (
    <Card
      cardId={card.defId}
      size={size}
      power={stats?.power}
      defense={stats?.defense}
      cost={cost ?? undefined}
      value={view.derived.currencyValues[iid]}
      badge={badge ?? counters}
      onClick={onClick}
      onPointerEnter={() => {
        if (inspectOnHover) hover({ defId: card.defId, iid });
        onHoverChange?.(true);
      }}
      onPointerLeave={() => {
        if (inspectOnHover) hover(null);
        onHoverChange?.(false);
      }}
      {...states}
    />
  );

  return (
    <motion.div
      layoutId={travels ? `card-${iid}` : undefined}
      layout={travels ? 'position' : undefined}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 420,
        damping: 34,
        ...(instantLayout ? { layout: { duration: 0 } } : {}),
      }}
      style={{ position: 'relative' }}
      {...(dropTarget ? { [DROP_TARGET_ATTR]: iid } : {})}
    >
      {dragStyle ? <div style={dragStyle}>{face}</div> : face}
    </motion.div>
  );
}
