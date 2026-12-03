import { describe, expect, it } from 'vitest';
import { fittingSize, NAME_SIZES } from './nameSize';

const fit = (wraps: (size: number) => boolean) => NAME_SIZES[fittingSize(NAME_SIZES, wraps)];

describe('card name size', () => {
  it('keeps the normal size for a name that fits', () => {
    expect(fit(() => false)).toBe(7.8);
  });

  it('takes the largest size at which the name fits on one line', () => {
    expect(fit((size) => size > 7.7)).toBe(7.6);
    expect(fit((size) => size > 7)).toBe(7);
  });

  it('stops at the smallest size, even if the name still wraps', () => {
    expect(fit(() => true)).toBe(5.6);
  });
});
