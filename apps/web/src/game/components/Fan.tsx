import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from 'react';
import styles from './Fan.module.css';

/** How many card widths fit in the element's container (null until measured). */
function useAvailableCards(): [React.RefObject<HTMLDivElement | null>, number | null] {
  const ref = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const container = el?.parentElement;
    if (!el || !container || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const card = el.querySelector<HTMLElement>(`.${styles.slot}`)?.offsetWidth ?? 0;
      if (card > 0) setAvailable(container.clientWidth / card);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    measure();
    return () => observer.disconnect();
  }, []);
  return [ref, available];
}

/** Card height as a multiple of its width (63 × 88 mm). */
const CARD_H = 88 / 63;

/** From this many cards, your hand shows only each card's left part: names and rules text align left. */
export const CROWDED = 12;

export interface Slot {
  /** Bottom-centre offset from the fan's bottom-centre, in card widths (y down). */
  x: number;
  y: number;
  deg: number;
}

/**
 * How far past the midpoint between two cards (in card widths) the pointer must be before the next
 * card to the right takes over, so the switch can't flicker back and forth at the boundary.
 */
const SWITCH_MARGIN = 0.03;

/**
 * Where a point is in a card's own frame, in card widths: the card is rotated about its
 * bottom-centre; x from -0.5 (left edge) to 0.5, y down from -CARD_H (top edge) to 0.
 */
function inCard(px: number, py: number, fan: DOMRect, card: number, s: Slot, maxY: number) {
  const th = (s.deg * Math.PI) / 180;
  const vx = px - (fan.left + fan.width / 2 + s.x * card);
  const vy = py - (fan.bottom - maxY * card + s.y * card);
  return {
    lx: (vx * Math.cos(th) + vy * Math.sin(th)) / card,
    ly: (-vx * Math.sin(th) + vy * Math.cos(th)) / card,
  };
}

/**
 * PICKING: which card the pointer lands on when no card is raised yet, judged from the hand's
 * resting layout: the card visibly in front there. Each card shows its left strip, up to where the
 * next card starts (the front card shows all of it), and only below its own top edge, so a back
 * card's corner peeking out above the card in front doesn't count.
 */
function cardAt(
  px: number,
  py: number,
  fan: DOMRect,
  card: number,
  slots: Slot[],
  spacing: number,
  maxY: number,
): number | null {
  const n = slots.length;
  let found: number | null = null;
  slots.forEach((s, i) => {
    const { lx, ly } = inCard(px, py, fan, card, s, maxY);
    const right = i === n - 1 ? 0.5 : -0.5 + spacing;
    // Later cards lie on top, so the last match wins.
    if (lx >= -0.5 && lx <= right && ly >= -CARD_H) found = i;
  });
  return found;
}

/**
 * SWITCHING: the card to keep raised as the pointer moves sideways from the raised card `active`.
 * `u` is the pointer's horizontal position (card widths from the fan's centre); `leftEdge(i)` is its
 * position relative to card i's resting left edge (negative: left of it).
 *
 * - Right: the next card takes over once the pointer is closer to its resting centre than to the
 *   raised card's (just past the midpoint between them).
 * - Left: the previous card takes over once the pointer leaves the raised card's resting outline on
 *   the left, which is where the previous card visibly starts.
 *
 * One step at a time (several on a fast move), so no card is skipped. Every point where a card can
 * be picked lies within its own range, so switching never overrides a fresh pick, and the two
 * directions' thresholds are far enough apart that a switch can't flip straight back. The same
 * rules for every hand size.
 */
export function stepFrom(
  active: number,
  u: number,
  leftEdge: (i: number) => number,
  slots: Slot[],
): number {
  const mid = (a: number, b: number) => (slots[a]!.x + slots[b]!.x) / 2;
  let i = active;
  while (i < slots.length - 1 && u > mid(i, i + 1) + SWITCH_MARGIN) i++;
  while (i > 0 && leftEdge(i) < 0) i--;
  return i;
}

/**
 * Lays cards out like a hand of cards held in a fan: every card pivots around one shared point
 * below the hand, so the card edges follow a smooth arc and each card's top-left corner (cost
 * and name) peeks out from under the next one.
 *
 * Geometry is in multiples of the card width (CSS `--card`), so the fan scales with the cards.
 * `facing="away"` is the opponent's hand: same fan, no hover lift.
 */
export function Fan({
  items,
  facing = 'toward',
  label,
  lift = true,
  onActiveChange,
  held = null,
  front = null,
}: {
  items: { key: string | number; node: ReactNode }[];
  facing?: 'toward' | 'away';
  label: string;
  /** Raise and straighten the card the pointer is on (your own hand). */
  lift?: boolean;
  /** The card the pointer is on changed (its key, or null): e.g. to show it in the inspector. */
  onActiveChange?: (key: string | number | null) => void;
  /**
   * A card being dragged (its key): it stays raised, on top, whatever the pointer does. The pointer
   * leaving the hand still clears the hovered card, so none stays raised after the drag.
   */
  held?: string | number | null;
  /** A card shown in front of the others without being raised: e.g. one sliding home. */
  front?: string | number | null;
}) {
  const [ref, available] = useAvailableCards();
  const [active, setActive] = useState<number | null>(null);
  const n = items.length;
  const mid = (n - 1) / 2;
  // Picking a card up forgets which card the pointer was on: when it's put back, it goes straight
  // to its place in the hand, not to the raised spot it was picked up from.
  const [heldBefore, setHeldBefore] = useState(held);
  if (held !== heldBefore) {
    setHeldBefore(held);
    if (held !== null) setActive(null);
  }
  const heldIndex = held === null ? -1 : items.findIndex((item) => item.key === held);
  const raised = heldIndex >= 0 ? heldIndex : active;
  // Distance between neighbouring cards along the arc: as wide as the space allows (so as much
  // of each name shows as possible), but never more than a natural fan's 0.72 card widths.
  const fallback = n <= 3 ? 0.72 : Math.max(0.3, 0.72 - (n - 3) * 0.065);
  const fitted = available === null || n < 2 ? fallback : (available - 1.35) / (n - 1);
  const spacing = Math.min(0.72, Math.max(0.22, fitted));
  // Angle between neighbouring cards; the arc's radius follows from spacing / angle.
  // Total spread is capped so big hands curve gently and stay compact.
  const stepDeg = Math.min(4.5, 26 / Math.max(n, 1));
  const radius = spacing / ((stepDeg * Math.PI) / 180);

  const slots = items.map((_, i) => {
    const deg = (i - mid) * stepDeg;
    const rad = (deg * Math.PI) / 180;
    // Bottom-centre of each card lies on the circle; the card points away from its centre.
    return { deg, x: radius * Math.sin(rad), y: radius * (1 - Math.cos(rad)) };
  });
  const maxDeg = Math.abs(slots[0]?.deg ?? 0);
  const maxRad = (maxDeg * Math.PI) / 180;
  const maxY = Math.max(0, ...slots.map((s) => s.y));
  const width = 2 * Math.abs(slots[0]?.x ?? 0) + 1 + CARD_H * Math.sin(maxRad);
  const height = CARD_H + maxY + 0.06;

  const activate = (i: number | null) => {
    if (i === active) return;
    setActive(i);
    onActiveChange?.(i === null ? null : items[i]!.key);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!lift || e.pointerType === 'touch' || !ref.current || heldIndex >= 0) return;
    const card = ref.current.querySelector<HTMLElement>(`.${styles.slot}`)?.offsetWidth ?? 0;
    if (card === 0) return;
    const fan = ref.current.getBoundingClientRect();
    if (active === null || active >= n) {
      activate(cardAt(e.clientX, e.clientY, fan, card, slots, spacing, maxY));
    } else {
      const u = (e.clientX - (fan.left + fan.width / 2)) / card;
      const leftEdge = (i: number) =>
        inCard(e.clientX, e.clientY, fan, card, slots[i]!, maxY).lx + 0.5;
      activate(stepFrom(active, u, leftEdge, slots));
    }
  };

  return (
    <div
      ref={ref}
      className={`${styles.fan} ${facing === 'away' ? styles.away : ''} ${lift ? styles.lift : ''}`}
      aria-label={label}
      role="group"
      data-crowded={facing === 'toward' && n >= CROWDED ? '' : undefined}
      onPointerMove={onPointerMove}
      onPointerLeave={() => activate(null)}
      style={
        {
          ['--fan-w' as string]: width,
          ['--fan-h' as string]: height,
          ['--fan-max-y' as string]: maxY,
        } as CSSProperties
      }
    >
      {items.map((item, i) => (
        <div
          key={item.key}
          className={styles.slot}
          data-active={lift && i === raised ? '' : undefined}
          data-held={i === heldIndex || item.key === front ? '' : undefined}
          style={
            {
              ['--x' as string]: slots[i]!.x,
              ['--y' as string]: slots[i]!.y,
              ['--r' as string]: `${slots[i]!.deg}deg`,
            } as CSSProperties
          }
        >
          {item.node}
        </div>
      ))}
    </div>
  );
}
