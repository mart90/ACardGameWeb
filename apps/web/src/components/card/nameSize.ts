import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Font sizes for a card's name, in card widths (cqw) for the classic style: the normal size first,
 * then smaller ones in small steps, so a name that would wrap onto a second line gets the largest
 * size that fits on one. A name too long even for the smallest wraps at that size. They're applied
 * as a scale of the style's own name size (`nameScale`), so every card style can set its own.
 */
export const NAME_SIZES: readonly number[] = Array.from(
  { length: 12 },
  (_, i) => Math.round((7.8 - i * 0.2) * 10) / 10,
); // 7.8, 7.6, …, 5.6

/** A name size as a scale (em) of the style's normal name size. */
export const nameScale = (size: number): number => size / NAME_SIZES[0]!;

/** The first size (index into `sizes`) at which `wraps` says the name fits on one line. */
export function fittingSize(sizes: readonly number[], wraps: (size: number) => boolean): number {
  for (let i = 0; i < sizes.length - 1; i++) if (!wraps(sizes[i]!)) return i;
  return sizes.length - 1;
}

/**
 * Every size inside a card is relative to its width, so a name wraps at all card sizes or at
 * none: each name is measured once per card style (each has its own font), then remembered (once
 * the web fonts have loaded, since a fallback font measures differently).
 */
const measured = new Map<string, number>();

/**
 * The name's font size (in cqw), measured on the rendered name: attach the ref to an element
 * holding only the name, inside the card. Until measured (and where nothing can be measured, as
 * in tests) it's the normal size.
 */
export function useNameSize(name: string, style = ''): [RefObject<HTMLSpanElement | null>, number] {
  const key = `${style}:${name}`;
  const ref = useRef<HTMLSpanElement>(null);
  // The last measurement, for the name it was made for.
  const [fit, setFit] = useState<{ key: string; index: number } | null>(null);

  useLayoutEffect(() => {
    if (measured.has(key)) return;
    let cancelled = false;
    const measure = () => {
      const el = ref.current;
      if (cancelled || !el || el.offsetHeight === 0) return;
      const rendered = el.style.fontSize;
      const wraps = (size: number) => {
        el.style.fontSize = `${nameScale(size)}em`;
        const style = getComputedStyle(el);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
        return el.offsetHeight > lineHeight * 1.5;
      };
      const index = fittingSize(NAME_SIZES, wraps);
      el.style.fontSize = rendered;
      const fonts = typeof document === 'undefined' ? undefined : document.fonts;
      if (!fonts || fonts.status === 'loaded') measured.set(key, index);
      setFit({ key, index });
    };
    measure();
    // Measure again once the web fonts are in: they're wider or narrower than the fallback.
    if (typeof document !== 'undefined' && document.fonts?.status !== 'loaded') {
      void document.fonts?.ready.then(measure);
    }
    return () => {
      cancelled = true;
    };
  }, [key]);

  const index = measured.get(key) ?? (fit?.key === key ? fit.index : 0);
  return [ref, NAME_SIZES[index]!];
}
