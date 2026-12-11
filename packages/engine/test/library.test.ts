import { describe, expect, it } from 'vitest';
import { abilityIds, CARD_LIBRARY, getAbility, getCardDef, TIERS } from '../src';

describe('card library', () => {
  const pool = CARD_LIBRARY.filter((c) => c.poolCopies > 0);

  it('has the pool: 91 distinct cards, 162 copies', () => {
    expect(pool).toHaveLength(91);
    expect(pool.reduce((n, c) => n + c.poolCopies, 0)).toBe(162);
  });

  it('has the copies per tier', () => {
    const copies = Object.fromEntries(
      TIERS.map((t) => [t, pool.filter((c) => c.cost === t).reduce((n, c) => n + c.poolCopies, 0)]),
    );
    expect(copies).toEqual({ 2: 28, 3: 28, 4: 28, 5: 28, 6: 26, 7: 24 });
  });

  it('has unique ids', () => {
    expect(new Set(CARD_LIBRARY.map((c) => c.id)).size).toBe(CARD_LIBRARY.length);
  });

  it('gives creatures stats and supports a kind', () => {
    for (const c of CARD_LIBRARY) {
      if (c.type === 'creature') {
        expect(c.power, c.id).toBeTypeOf('number');
        expect(c.defense, c.id).toBeTypeOf('number');
      }
      if (c.type === 'support') expect(c.supportKind, c.id).toBeDefined();
      if (c.type === 'currency') expect(c.value, c.id).toBeTypeOf('number');
    }
  });

  it('throws on unknown ids', () => {
    expect(() => getCardDef('nope')).toThrow(/Unknown card id/);
  });

  it('every card has an ability, unless it is fully described by its data', () => {
    // Stats, keywords and attach bonuses only. Adding a card with rules text means adding it to
    // the ability registry, or deliberately to this list.
    const dataOnly = [
      'silver',
      'gold',
      'swordsman',
      'horseman',
      'assassin',
      'horse-archer',
      'knight',
      'mangonel',
      'champion',
      'trebuchet',
      'paladin', // a keyword: unblockableByWeak
      'rage',
      'devotion', // grants the devotion keyword
      'inspiration',
      'wings',
      'siege-engineers',
      'falcon', // a keyword: ignoresEnemySupports
    ];
    const withoutAbility = CARD_LIBRARY.map((c) => c.id).filter((id) => !getAbility(id));
    expect(withoutAbility.sort()).toEqual(dataOnly.sort());
  });

  it('every ability belongs to a card in the library', () => {
    const ids = new Set(CARD_LIBRARY.map((c) => c.id));
    expect(abilityIds().filter((id) => !ids.has(id))).toEqual([]);
  });
});
