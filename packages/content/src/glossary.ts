import type { CardDef, CardType, Keyword, Subtype, SupportKind } from '@acg/engine';

export interface GlossaryEntry {
  id: string;
  term: string;
  text: string;
  /** Words in rules text that refer to this entry (lowercase). */
  matches: string[];
}

/** Keywords and rules terms shown in tooltips and the glossary. */
export const GLOSSARY: GlossaryEntry[] = [
  {
    id: 'flying',
    term: 'Flying',
    text: 'Can only be blocked by flying or ranged units.',
    matches: ['flying'],
  },
  { id: 'ranged', term: 'Ranged', text: 'Can block flying units.', matches: ['ranged'] },
  {
    id: 'overwhelming',
    term: 'Overwhelming',
    text: "When blocked, still deals damage equal to its power minus the blockers' total health.",
    matches: ['overwhelming'],
  },
  {
    id: 'taunt',
    term: 'Taunt',
    text: "The defender can't assign a blocker to units without taunt until all units with taunt are blocked.",
    matches: ['taunt'],
  },
  {
    id: 'cannotBlock',
    term: "Can't block",
    text: 'Can only be played as an attacker.',
    matches: ["can't block"],
  },
  {
    id: 'devotion',
    term: 'Devotion',
    text: "When combat resolves, this unit's owner gains life equal to its power.",
    matches: ['devotion'],
  },
  {
    id: 'cantBeBlocked',
    term: "Can't be blocked",
    text: "When this attacks, the defender can't assign blockers to it.",
    matches: ["can't be blocked"],
  },
  { id: 'exile', term: 'Exile', text: 'Remove the card from the game.', matches: ['exile'] },
  {
    id: 'attached',
    term: 'Attach',
    text: 'Played onto a unit during combat. Leaves play when that unit does.',
    matches: ['attach'],
  },
  {
    id: 'instant',
    term: 'Instant support',
    text: "Resolves immediately, then is set aside until the end of combat. Can't start combat.",
    matches: [],
  },
  {
    id: 'permanent',
    term: 'Permanent support',
    text: 'Stays in play until the end of combat. Can start combat.',
    matches: [],
  },
  {
    id: 'blocked',
    term: 'Blocked',
    text: "An attacker is blocked if its power is less than the blockers' total health, or its health is less than or equal to their total power.",
    matches: ['blocked'],
  },
];

const BY_ID = new Map(GLOSSARY.map((g) => [g.id, g]));

export const TYPE_NAMES: Record<CardType, string> = {
  currency: 'Currency',
  action: 'Action',
  leader: 'Leader',
  creature: 'Unit',
  support: 'Support',
};

export const SUBTYPE_NAMES: Record<Subtype, string> = {
  infantry: 'Infantry',
  cavalry: 'Cavalry',
  ranged: 'Ranged',
  flying: 'Flying',
  siege: 'Siege',
  legendary: 'Legendary',
};

export const SUPPORT_KIND_NAMES: Record<SupportKind, string> = {
  instant: 'Instant',
  permanent: 'Permanent',
  attached: 'Attached',
};

/** "Unit — Legendary Cavalry", "Support — Attached", "Action". */
export function typeLine(def: CardDef): string {
  const parts: string[] = [];
  if (def.type === 'support' && def.supportKind) parts.push(SUPPORT_KIND_NAMES[def.supportKind]);
  parts.push(...def.subtypes.map((t) => SUBTYPE_NAMES[t]));
  return parts.length ? `${TYPE_NAMES[def.type]} — ${parts.join(' ')}` : TYPE_NAMES[def.type];
}

const KEYWORD_GLOSSARY: Record<Keyword, string | null> = {
  overwhelming: 'overwhelming',
  taunt: 'taunt',
  cannotBlock: 'cannotBlock',
  unblockableByInfantry: 'cantBeBlocked',
  canBlockFlying: 'flying',
  exileWhenBlocked: 'exile',
  ignoresEnemySupports: null,
  unblockableByWeak: 'cantBeBlocked',
  devotion: 'devotion',
  deniesDevotion: 'devotion',
};

/** Glossary entries relevant to a card: from its data and from words in its rules text. */
export function glossaryFor(def: CardDef, text: string): GlossaryEntry[] {
  const ids = new Set<string>();
  for (const t of def.subtypes) if (BY_ID.has(t)) ids.add(t);
  for (const k of def.keywords) {
    const id = KEYWORD_GLOSSARY[k];
    if (id) ids.add(id);
  }
  if (def.supportKind) ids.add(def.supportKind);
  // From the same matching as the bold keywords, so a longer term wins ("can't be blocked" isn't
  // also "blocked").
  for (const t of tokenizeRules(text)) if (t.entry) ids.add(t.entry.id);
  return GLOSSARY.filter((g) => ids.has(g.id));
}

/** Splits rules text into plain and keyword segments, for bolding and tooltips. */
export function tokenizeRules(text: string): { text: string; entry?: GlossaryEntry }[] {
  // Longest first, so a term inside a longer one ("blocked" in "can't be blocked") loses.
  const terms = GLOSSARY.flatMap((g) => g.matches.map((m) => ({ m, g }))).sort(
    (a, b) => b.m.length - a.m.length,
  );
  if (!text || terms.length === 0) return text ? [{ text }] : [];
  const pattern = new RegExp(
    `\\b(${terms.map((t) => t.m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
    'gi',
  );
  const out: { text: string; entry?: GlossaryEntry }[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push({ text: text.slice(last, match.index) });
    const entry = terms.find((t) => t.m === match[0].toLowerCase())?.g;
    out.push({ text: match[0], ...(entry ? { entry } : {}) });
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
