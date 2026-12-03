import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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

/** From this many cards, your hand shows only each card's left part: rules text aligns left. */
export const CROWDED = 12;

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
}: {
  items: { key: string | number; node: ReactNode }[];
  facing?: 'toward' | 'away';
  label: string;
  /** Raise and straighten a card on hover (your own hand). */
  lift?: boolean;
}) {
  const [ref, available] = useAvailableCards();
  const n = items.length;
  const mid = (n - 1) / 2;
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

  return (
    <div
      ref={ref}
      className={`${styles.fan} ${facing === 'away' ? styles.away : ''} ${lift ? styles.lift : ''}`}
      aria-label={label}
      role="group"
      data-crowded={facing === 'toward' && n >= CROWDED ? '' : undefined}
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
