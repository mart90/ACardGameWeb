import { CARD_LIBRARY, DEFAULT_RULES, getCardDef, TIERS } from '@acg/engine';
import { CARD_TEXT } from './cards';
import { typeLine } from './glossary';

const nameOf = (id: string) => CARD_TEXT[id]?.name ?? id;

/**
 * One card in a line: "Knight (Creature — Cavalry, cost 5, 4/3): rules text". With `copies`,
 * also how many copies are in its shop pile.
 */
export function describeCard(id: string, options: { copies?: boolean } = {}): string {
  const def = getCardDef(id);
  const text = CARD_TEXT[id]?.text ?? '';
  const facts = [typeLine(def)];
  if (def.cost !== null) facts.push(`cost ${def.cost}`);
  if (def.type === 'creature') facts.push(`${def.power ?? 0}/${def.defense ?? 0}`);
  if (def.type === 'currency') facts.push(`worth ${def.value ?? 0}`);
  if (options.copies && def.poolCopies > 0) {
    facts.push(`${def.poolCopies} ${def.poolCopies === 1 ? 'copy' : 'copies'}`);
  }
  return `${nameOf(id)} (${facts.join(', ')})${text ? `: ${text}` : ''}`;
}

/** Card ids matching a name: exact (ignoring case) first, then partial matches. */
export function findCards(query: string): string[] {
  const q = query.trim().toLowerCase();
  const all = CARD_LIBRARY.map((c) => c.id);
  const exact = all.filter((id) => nameOf(id).toLowerCase() === q || id === q);
  if (exact.length > 0) return exact;
  return all.filter((id) => nameOf(id).toLowerCase().includes(q));
}

/**
 * Every card, in Markdown: the basic supply, the shop piles by cost (with how many copies each
 * pile holds), and cards that are only ever gained. All of it is public information.
 */
export function cardsReference(): string {
  const basics = DEFAULT_RULES.basicSupply;
  const pool = CARD_LIBRARY.filter((c) => c.poolCopies > 0);
  const other = CARD_LIBRARY.filter((c) => c.poolCopies === 0 && !basics.includes(c.id));
  const byName = (a: { id: string }, b: { id: string }) => nameOf(a.id).localeCompare(nameOf(b.id));
  const lines = [
    '# Cards',
    '',
    'Every card in the game. Cards in the shop piles are listed by cost, with the number of',
    'copies in that pile; each pile is shuffled face down at the start of the game.',
    '',
    '## Basic supply (always available to buy)',
    '',
    ...basics.map((id) => `- ${describeCard(id)}`),
  ];
  for (const tier of TIERS) {
    const cards = pool.filter((c) => c.cost === tier).sort(byName);
    const copies = cards.reduce((n, c) => n + c.poolCopies, 0);
    lines.push(
      '',
      `## ${tier}-cost pile (${cards.length} cards, ${copies} copies)`,
      '',
      ...cards.map((c) => `- ${describeCard(c.id, { copies: true })}`),
    );
  }
  if (other.length > 0) {
    lines.push(
      '',
      '## Not in the shop piles (only gained through other cards)',
      '',
      ...other.sort(byName).map((c) => `- ${describeCard(c.id)}`),
    );
  }
  return `${lines.join('\n')}\n`;
}
