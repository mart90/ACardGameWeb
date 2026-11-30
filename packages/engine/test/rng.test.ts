import { describe, expect, it } from 'vitest';
import { nextInt, seedRng, shuffle } from '../src';

describe('rng', () => {
  it('is deterministic for a given seed', () => {
    const a = shuffle([1, 2, 3, 4, 5, 6, 7, 8], seedRng(42));
    const b = shuffle([1, 2, 3, 4, 5, 6, 7, 8], seedRng(42));
    expect(a).toEqual(b);
  });

  it('differs between seeds', () => {
    const [a] = shuffle([...Array(20).keys()], seedRng(1));
    const [b] = shuffle([...Array(20).keys()], seedRng(2));
    expect(a).not.toEqual(b);
  });

  it('shuffle keeps every element and does not mutate the input', () => {
    const input = [...Array(50).keys()];
    const [out] = shuffle(input, seedRng(7));
    expect(input).toEqual([...Array(50).keys()]);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
  });

  it('state round-trips through JSON', () => {
    const s = seedRng(123);
    const restored = JSON.parse(JSON.stringify(s));
    expect(nextInt(restored, 1000)).toEqual(nextInt(s, 1000));
  });

  it('nextInt stays in range and covers it', () => {
    let s = seedRng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const [v, ns] = nextInt(s, 6);
      s = ns;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
      seen.add(v);
    }
    expect(seen.size).toBe(6);
  });
});
