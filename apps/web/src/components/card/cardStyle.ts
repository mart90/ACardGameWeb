import { useSyncExternalStore } from 'react';

/**
 * Alternative card designs to compare (picked in the gallery). Every style shows the same
 * information in the same places; only the look differs. The choice applies everywhere cards are
 * shown, so it can be judged on the board too, and is remembered in this browser.
 */
export type CardStyle = 'classic' | 'manuscript' | 'heraldry' | 'ironbound' | 'cathedral';

export const CARD_STYLES: { id: CardStyle; label: string; description: string }[] = [
  { id: 'manuscript', label: 'Manuscript', description: 'An illuminated page: vellum, ink, gold' },
  { id: 'classic', label: 'Classic', description: 'The first design' },
  { id: 'heraldry', label: 'Heraldry', description: 'Tinctures, banners and shields' },
  { id: 'ironbound', label: 'Ironbound', description: 'Oak bound in iron, with brass plates' },
  { id: 'cathedral', label: 'Cathedral', description: 'Stained glass and lead' },
];

/** The chosen design; the rest of the UI is styled to match it. */
const DEFAULT_STYLE: CardStyle = 'manuscript';
const KEY = 'acg.cardStyle';
const listeners = new Set<() => void>();

function isStyle(value: unknown): value is CardStyle {
  return CARD_STYLES.some((s) => s.id === value);
}

function read(): CardStyle {
  try {
    const stored = localStorage.getItem(KEY);
    return isStyle(stored) ? stored : DEFAULT_STYLE;
  } catch {
    return DEFAULT_STYLE;
  }
}

let current: CardStyle = typeof localStorage === 'undefined' ? DEFAULT_STYLE : read();

export function setCardStyle(style: CardStyle): void {
  current = style;
  try {
    localStorage.setItem(KEY, style);
  } catch {
    // Not remembered (private mode, blocked storage): it still applies for this visit.
  }
  for (const l of listeners) l();
}

export function useCardStyle(): CardStyle {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => current,
    () => DEFAULT_STYLE,
  );
}
