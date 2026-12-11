import { CARD_LIBRARY, getCardDef } from '@acg/engine';
import { describe, expect, it } from 'vitest';
import { CARD_TEXT, glossaryFor, tokenizeRules, typeLine } from '../src';

describe('card text', () => {
  it('exists for every card in the library, and only for those', () => {
    const ids = CARD_LIBRARY.map((c) => c.id).sort();
    expect(Object.keys(CARD_TEXT).sort()).toEqual(ids);
  });

  it('gives every card a name, and rules text to every card with an ability', () => {
    for (const c of CARD_LIBRARY) {
      expect(CARD_TEXT[c.id]!.name.trim(), c.id).not.toBe('');
    }
    const vanilla = ['silver', 'gold', 'swordsman', 'horseman', 'knight'];
    for (const c of CARD_LIBRARY.filter((c) => !vanilla.includes(c.id))) {
      expect(CARD_TEXT[c.id]!.text.trim(), c.id).not.toBe('');
    }
  });

  it('never uses the legacy game title', () => {
    expect(JSON.stringify(CARD_TEXT).toLowerCase()).not.toContain('cards for gamers');
  });
});

describe('type line', () => {
  it.each([
    ['dragon', 'Unit — Legendary Flying'],
    ['rage', 'Support — Attached'],
    ['wall', 'Support — Permanent'],
    ['well', 'Action'],
    ['silver', 'Currency'],
  ])('%s → %s', (id, line) => {
    expect(typeLine(getCardDef(id))).toBe(line);
  });
});

describe('glossary', () => {
  it('finds keywords from card data and rules text', () => {
    const terms = (id: string) =>
      glossaryFor(getCardDef(id), CARD_TEXT[id]!.text).map((g) => g.term);
    expect(terms('trebuchet')).toEqual(expect.arrayContaining(['Overwhelming', "Can't block"]));
    expect(terms('wings')).toEqual(expect.arrayContaining(['Flying', 'Attach']));
    expect(terms('horse-archer')).toContain('Ranged');
  });

  it('uses the longest term: "can\'t be blocked" is not also "blocked"', () => {
    const terms = (id: string) =>
      glossaryFor(getCardDef(id), CARD_TEXT[id]!.text).map((g) => g.term);
    expect(terms('paladin')).toContain("Can't be blocked");
    expect(terms('paladin')).not.toContain('Blocked');
    expect(terms('horse-archer')).toContain("Can't be blocked");
    expect(terms('tree-of-life')).toContain('Blocked');
    const tokens = tokenizeRules("Can't be blocked by infantry.").filter((t) => t.entry);
    expect(tokens.map((t) => [t.text, t.entry!.term])).toEqual([
      ["Can't be blocked", "Can't be blocked"],
    ]);
  });

  it('tokenizes rules text around keywords without losing text', () => {
    const text = "Can't block. Overwhelming.";
    const tokens = tokenizeRules(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(tokens.filter((t) => t.entry).map((t) => t.entry!.term)).toEqual([
      "Can't block",
      'Overwhelming',
    ]);
  });
});
