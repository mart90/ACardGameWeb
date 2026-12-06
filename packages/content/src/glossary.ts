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
    text: "When blocked, still deals its power minus the blockers' total health.",
    matches: ['overwhelming'],
  },
  {
    id: 'taunt',
    term: 'Taunt',
    text: 'While this attacks unblocked, the defender must block it before blocking anything else.',
    matches: ['taunt'],
  },
  {
    id: 'cannotBlock',
    term: "Can't block",
    text: 'Can only be played as an attacker.',
    matches: ["can't block"],
  },
  { id: 'exile', term: 'Exile', text: 'Remove the card from the game.', matches: ['exile'] },
  {
    id: 'legendary',
    term: 'Legendary',
    text: 'A unit subtype. Some cards affect legendary units.',
    matches: ['legendary'],
  },
  {
    id: 'attached',
    term: 'Attach',
    text: 'Played onto a unit during combat. Leaves play when that unit does.',
    matches: ['attach'],
  },
  {
    id: 'instant',
    term: 'Instant support',
    text: "Resolves immediately, then is discarded. Can't start combat.",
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
    text: "An attacker is blocked if its power is less than the blockers' total health, or its health is at most their total power.",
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
  onlyBlockableByRanged: 'ranged',
  canBlockFlying: 'flying',
  exileWhenBlocked: 'exile',
  ignoresEnemySupports: null,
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
  const lower = text.toLowerCase();
  for (const g of GLOSSARY) if (g.matches.some((m) => lower.includes(m))) ids.add(g.id);
  return GLOSSARY.filter((g) => ids.has(g.id));
}

/** Splits rules text into plain and keyword segments, for bolding and tooltips. */
export function tokenizeRules(text: string): { text: string; entry?: GlossaryEntry }[] {
  const terms = GLOSSARY.flatMap((g) => g.matches.map((m) => ({ m, g })));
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
