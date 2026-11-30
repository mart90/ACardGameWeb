/**
 * Seeded, serializable PRNG (sfc32). The full RNG state lives in game state, so a game can be
 * saved, replayed and validated on the server. Never use Math.random in the engine.
 */
export type RngState = readonly [number, number, number, number];

export function seedRng(seed: number): RngState {
  // Expand one 32-bit seed into four words (splitmix32), then warm up.
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
  let state: RngState = [next(), next(), next(), next()];
  for (let i = 0; i < 12; i++) state = nextUint32(state)[1];
  return state;
}

/** Returns [value in 0..2^32-1, new state]. */
export function nextUint32(state: RngState): [number, RngState] {
  let [a, b, c, d] = state;
  const t = (((a + b) >>> 0) + d) >>> 0;
  d = (d + 1) >>> 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) >>> 0;
  c = ((c << 21) | (c >>> 11)) >>> 0;
  c = (c + t) >>> 0;
  return [t, [a >>> 0, b, c, d]];
}

/** Uniform integer in [0, maxExclusive). */
export function nextInt(state: RngState, maxExclusive: number): [number, RngState] {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`maxExclusive must be a positive integer, got ${maxExclusive}`);
  }
  // Rejection sampling to avoid modulo bias.
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  let s = state;
  for (;;) {
    const [v, ns] = nextUint32(s);
    s = ns;
    if (v < limit) return [v % maxExclusive, s];
  }
}

/** Fisher–Yates shuffle. Returns a new array and the new RNG state; the input is not mutated. */
export function shuffle<T>(items: readonly T[], state: RngState): [T[], RngState] {
  const out = items.slice();
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [j, ns] = nextInt(s, i + 1);
    s = ns;
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return [out, s];
}
