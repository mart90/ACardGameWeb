import type { AttachSpec, CardDef, Keyword, Subtype, SupportKind } from './types';

// Compact constructors so the library reads like a table.
const currency = (id: string, cost: number, value: number, poolCopies = 2): CardDef => ({
  id,
  type: 'currency',
  cost,
  value,
  poolCopies,
  subtypes: [],
  keywords: [],
});

const action = (id: string, cost: number): CardDef => ({
  id,
  type: 'action',
  cost,
  poolCopies: 2,
  subtypes: [],
  keywords: [],
});

const leader = (id: string, cost: number): CardDef => ({
  id,
  type: 'leader',
  cost,
  poolCopies: 1,
  subtypes: [],
  keywords: [],
});

const creature = (
  id: string,
  cost: number | null,
  power: number,
  defense: number,
  subtypes: Subtype[] = [],
  keywords: Keyword[] = [],
  poolCopies = 2,
): CardDef => ({ id, type: 'creature', cost, power, defense, poolCopies, subtypes, keywords });

const support = (
  id: string,
  cost: number,
  supportKind: Exclude<SupportKind, 'attached'>,
): CardDef => ({
  id,
  type: 'support',
  cost,
  supportKind,
  poolCopies: 2,
  subtypes: [],
  keywords: [],
});

const equipment = (id: string, cost: number, attach: AttachSpec, poolCopies = 2): CardDef => ({
  id,
  type: 'support',
  cost,
  supportKind: 'attached',
  attach,
  poolCopies,
  subtypes: [],
  keywords: [],
});

/**
 * All cards, ported from the legacy v0.4 library (see docs/02-card-catalog.md).
 * Ids are the legacy names as slugs; they are internal and get renamed during the retheme.
 * Abilities are added in phase 3.
 */
export const CARD_LIBRARY: readonly CardDef[] = [
  // Basic supply and gained-only cards
  currency('silver', 3, 1, 0),
  currency('gold', 6, 2, 0),
  creature('the-messiah', null, 3, 5, ['infantry'], ['devotion'], 0),

  // Tier 2
  currency('alms', 2, 0),
  leader('socrates', 2),
  leader('cleopatra', 2),
  leader('julius-caesar', 2),
  leader('alexander', 2),
  creature('thief', 2, 1, 1),
  creature('swordsman', 2, 2, 2, ['infantry']),
  creature('squire', 2, 1, 2, ['infantry']),
  creature('scout', 2, 2, 1, ['cavalry']),
  equipment('rage', 2, { target: 'any', power: 3 }),
  equipment('devotion', 2, {
    target: 'friendly',
    excludesSubtype: 'siege',
    grantsKeywords: ['devotion'],
  }),
  support('blacksmith', 2, 'permanent'),
  support('rout', 2, 'instant'),
  action('trade', 2),
  action('market', 2),
  action('well', 2),

  // Tier 3
  leader('attila-the-hun', 3),
  leader('thomas-aquinas', 3),
  leader('charlemagne', 3),
  leader('joan-of-arc', 3),
  creature('horseman', 3, 3, 2, ['cavalry']),
  creature('assassin', 3, 6, 1, ['infantry'], ['cannotBlock', 'exileWhenBlocked']),
  creature('eager-recruit', 3, 1, 2, ['infantry']),
  creature('archer', 3, 1, 1, ['ranged']),
  creature('crow', 3, 1, 1, ['flying']),
  equipment('inspiration', 3, { target: 'any', power: 3, defense: 2 }),
  support('wall', 3, 'permanent'),
  support('demolish', 3, 'instant'),
  action('revival', 3),
  action('sacrifice', 3),
  action('merchant', 3),
  action('spy', 3),

  // Tier 4
  leader('adam-smith', 4),
  leader('machiavelli', 4),
  leader('shakespeare', 4),
  leader('subutai', 4),
  creature('pikeman', 4, 2, 3, ['infantry']),
  creature('hero', 4, 1, 1, ['infantry']),
  creature('captain', 4, 1, 3),
  creature('springald', 4, 2, 1, ['ranged']),
  creature('horse-archer', 4, 3, 1, ['ranged', 'cavalry'], ['unblockableByInfantry']),
  equipment('vigilance', 4, { target: 'friendly', power: 2, defense: 2 }),
  support('copy', 4, 'instant'),
  support('volley', 4, 'permanent'),
  action('reason', 4),
  action('inn', 4),
  action('raid', 4),
  action('reform', 4),

  // Tier 5
  leader('napoleon', 5),
  leader('henry-george', 5),
  creature('knight', 5, 4, 4, ['cavalry']),
  creature('falcon', 5, 2, 2, ['flying'], ['ignoresEnemySupports']),
  creature('crossbowman', 5, 3, 2, ['ranged']),
  creature('mangonel', 5, 5, 1, ['siege'], ['overwhelming']),
  creature('monk', 5, 2, 4, [], ['devotion', 'deniesDevotion']),
  support('snipe', 5, 'instant'),
  support('strategy', 5, 'instant'),
  equipment('charm', 5, { target: 'enemy' }),
  equipment('wings', 5, { target: 'any', power: 3, grantsSubtypes: ['flying'] }),
  support('swarm', 5, 'permanent'),
  action('upgrade', 5),
  action('replenish', 5),
  action('university', 5),

  // Tier 6
  leader('victoria', 6),
  leader('gandhi', 6),
  leader('beethoven', 6),
  leader('einstein', 6),
  creature('paladin', 6, 5, 3, ['cavalry'], ['unblockableByWeak']),
  creature('eagle', 6, 3, 3, ['flying']),
  creature('champion', 6, 4, 5, ['infantry'], ['taunt']),
  creature('trebuchet', 6, 7, 1, ['siege'], ['cannotBlock', 'overwhelming']),
  support('barrage', 6, 'instant'),
  support('castle', 6, 'permanent'),
  support('flanking', 6, 'permanent'),
  support('monastery', 6, 'permanent'),
  action('plunder', 6),
  action('library', 6),
  action('alchemy', 6),

  // Tier 7
  currency('diamond', 7, 3),
  leader('the-ancient', 7),
  creature('storyteller', 7, 1, 1, ['infantry']),
  creature('tree-of-life', 7, 1, 10, ['legendary'], ['canBlockFlying']),
  creature('pegasus', 7, 3, 3, ['legendary', 'cavalry'], ['overwhelming']),
  creature('dragon', 7, 6, 3, ['legendary', 'flying']),
  equipment('the-message', 7, { target: 'friendly', grantsKeywords: ['devotion'] }, 1),
  support('valor', 7, 'permanent'),
  equipment('siege-engineers', 7, { target: 'any', requiresSubtype: 'siege', power: 8 }),
  support('wisdom', 7, 'permanent'),
  action('storm', 7),
  action('industry', 7),
  action('free-trade', 7),
];

const BY_ID: ReadonlyMap<string, CardDef> = new Map(CARD_LIBRARY.map((c) => [c.id, c]));

export function getCardDef(id: string): CardDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown card id: ${id}`);
  return def;
}

export function hasCardDef(id: string): boolean {
  return BY_ID.has(id);
}
