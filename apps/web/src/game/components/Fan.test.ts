import { describe, expect, it } from 'vitest';
import { stepFrom, type Slot } from './Fan';

/** A straight row of cards `spacing` card widths apart, centred on 0. */
const row = (n: number, spacing: number): Slot[] =>
  Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * spacing, y: 0, deg: 0 }));

/** Switching in a straight row: the pointer's position relative to card i's left edge. */
const step = (slots: Slot[], active: number, u: number) =>
  stepFrom(active, u, (i) => u - (slots[i]!.x - 0.5), slots);

describe('hand hover: switching from a raised card', () => {
  for (const [n, spacing] of [
    [7, 0.62],
    [11, 0.4],
    [13, 0.33],
  ] as const) {
    const slots = row(n, spacing);

    it(`${n} cards: right switches just past the midpoint between two cards`, () => {
      const mid = (slots[3]!.x + slots[4]!.x) / 2;
      expect(step(slots, 3, mid + 0.01)).toBe(3);
      expect(step(slots, 3, mid + 0.05)).toBe(4);
    });

    it(`${n} cards: left switches once the pointer leaves the raised card's left edge`, () => {
      const edge = slots[4]!.x - 0.5;
      expect(step(slots, 4, edge + 0.01)).toBe(4);
      expect(step(slots, 4, edge - 0.01)).toBe(3);
    });

    it(`${n} cards: never overrides a pick (anywhere a card visibly shows at rest)`, () => {
      for (let i = 0; i < n; i++) {
        const left = slots[i]!.x - 0.5;
        const right = i === n - 1 ? slots[i]!.x + 0.5 : slots[i + 1]!.x - 0.5;
        for (let u = left + 0.001; u < right; u += 0.02) expect(step(slots, i, u)).toBe(i);
      }
    });

    it(`${n} cards: a switch can't flip straight back`, () => {
      const mid = (slots[3]!.x + slots[4]!.x) / 2 + 0.05;
      expect(step(slots, step(slots, 3, mid), mid)).toBe(4);
      const edge = slots[4]!.x - 0.5 - 0.01;
      expect(step(slots, step(slots, 4, edge), edge)).toBe(3);
    });
  }

  it('steps one card at a time, so a fast move skips nothing it passes', () => {
    const slots = row(11, 0.4);
    expect(step(slots, 0, slots[5]!.x)).toBe(5);
    expect(step(slots, 9, slots[2]!.x - 0.4)).toBe(2);
  });
});
