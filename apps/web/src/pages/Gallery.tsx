import { cardText, GLOSSARY } from '@acg/content';
import type { CardType } from '@acg/engine';
import { CARD_LIBRARY } from '@acg/engine';
import { useMemo, useRef, useState } from 'react';
import { Card, CardBack, type CardSize } from '../components/card/Card';
import { CARD_STYLES, setCardStyle, useCardStyle } from '../components/card/cardStyle';
import { CardInspector } from '../components/inspector/CardInspector';
import styles from './Gallery.module.css';

const TYPES: CardType[] = ['currency', 'action', 'leader', 'creature', 'support'];
const TYPE_LABELS: Record<CardType, string> = {
  currency: 'Currency',
  action: 'Actions',
  leader: 'Leaders',
  creature: 'Units',
  support: 'Supports',
};
type CostFilter = 'all' | 'basic' | 2 | 3 | 4 | 5 | 6 | 7;
const COSTS: CostFilter[] = ['all', 'basic', 2, 3, 4, 5, 6, 7];
const SIZES: { size: CardSize; label: string }[] = [
  { size: 'sm', label: 'Small' },
  { size: 'md', label: 'Medium' },
  { size: 'lg', label: 'Large' },
];

/** Basics first, then by cost, then type, then name. */
function sortKey(id: string): [number, number, number, string] {
  const def = CARD_LIBRARY.find((c) => c.id === id)!;
  return [def.poolCopies === 0 ? 0 : 1, def.cost ?? 99, TYPES.indexOf(def.type), cardText(id).name];
}

function compare(a: string, b: string): number {
  const ka = sortKey(a);
  const kb = sortKey(b);
  for (let i = 0; i < ka.length; i++) {
    if (ka[i]! < kb[i]!) return -1;
    if (ka[i]! > kb[i]!) return 1;
  }
  return 0;
}

export function Gallery() {
  const [types, setTypes] = useState<Set<CardType>>(new Set());
  const [cost, setCost] = useState<CostFilter>('all');
  const [query, setQuery] = useState('');
  const [size, setSize] = useState<CardSize>('md');
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const cardStyle = useCardStyle();
  const glossary = useRef<HTMLDialogElement>(null);

  const cards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CARD_LIBRARY.filter((def) => {
      if (types.size > 0 && !types.has(def.type)) return false;
      if (cost === 'basic' && def.poolCopies > 0) return false;
      if (typeof cost === 'number' && (def.cost !== cost || def.poolCopies === 0)) return false;
      if (q) {
        const { name, text } = cardText(def.id);
        if (!`${name} ${text} ${def.subtypes.join(' ')}`.toLowerCase().includes(q)) return false;
      }
      return true;
    })
      .map((d) => d.id)
      .sort(compare);
  }, [types, cost, query]);

  const toggleType = (t: CardType) =>
    setTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  const inspected = hovered ?? selected;

  return (
    <div className={styles.page}>
      <div className={styles.toolbar} role="search">
        <input
          className={styles.search}
          type="search"
          placeholder="Search names, rules, subtypes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search cards"
        />

        <div className={styles.group} role="group" aria-label="Card type">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`${styles.chip} ${styles[`chip-${t}`]}`}
              aria-pressed={types.has(t)}
              onClick={() => toggleType(t)}
            >
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        <div className={styles.group} role="group" aria-label="Cost">
          {COSTS.map((c) => (
            <button
              key={c}
              type="button"
              className={styles.chip}
              aria-pressed={cost === c}
              onClick={() => setCost(c)}
            >
              {c === 'all' ? 'Any cost' : c === 'basic' ? 'Basic' : c}
            </button>
          ))}
        </div>

        <div className={styles.group} role="group" aria-label="Card size">
          {SIZES.map((s) => (
            <button
              key={s.size}
              type="button"
              className={styles.chip}
              aria-pressed={size === s.size}
              onClick={() => setSize(s.size)}
            >
              {s.label}
            </button>
          ))}
        </div>

        <button type="button" className={styles.chip} onClick={() => glossary.current?.showModal()}>
          Glossary
        </button>

        <div className={styles.styleRow} role="group" aria-label="Card style">
          <span className={styles.styleLabel}>Card style</span>
          {CARD_STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={styles.chip}
              aria-pressed={cardStyle === s.id}
              title={s.description}
              onClick={() => setCardStyle(s.id)}
            >
              {s.label}
            </button>
          ))}
          <span className={styles.styleNote}>
            {CARD_STYLES.find((s) => s.id === cardStyle)!.description}. Also used in games.
          </span>
        </div>
      </div>

      <div className={styles.body}>
        <main className={styles.main}>
          <p className={styles.count}>
            {cards.length} {cards.length === 1 ? 'card' : 'cards'}
          </p>
          <div className={`${styles.grid} ${styles[`grid-${size}`]}`}>
            {cards.map((id) => {
              const def = CARD_LIBRARY.find((c) => c.id === id)!;
              return (
                <Card
                  key={id}
                  cardId={id}
                  size={size}
                  selected={selected === id}
                  badge={def.poolCopies > 1 ? `×${def.poolCopies}` : undefined}
                  onClick={() => setSelected((cur) => (cur === id ? null : id))}
                  onPointerEnter={() => setHovered(id)}
                  onPointerLeave={() => setHovered(null)}
                />
              );
            })}
          </div>

          <section className={styles.states} aria-labelledby="states-title">
            <h2 id="states-title">Card states</h2>
            <p>How cards will look in play.</p>
            <div className={styles.stateRow}>
              <figure>
                <Card cardId="knight" size="sm" />
                <figcaption>Default</figcaption>
              </figure>
              <figure>
                <Card cardId="knight" size="sm" playable />
                <figcaption>Playable</figcaption>
              </figure>
              <figure>
                <Card cardId="knight" size="sm" selected />
                <figcaption>Selected</figcaption>
              </figure>
              <figure>
                <Card cardId="knight" size="sm" targetable />
                <figcaption>Targetable</figcaption>
              </figure>
              <figure>
                <Card cardId="knight" size="sm" dimmed />
                <figcaption>Unavailable</figcaption>
              </figure>
              <figure>
                <Card cardId="knight" size="sm" power={7} defense={1} />
                <figcaption>Buffed / damaged</figcaption>
              </figure>
              <figure>
                <Card cardId="dragon" size="sm" cost={5} />
                <figcaption>Discounted</figcaption>
              </figure>
              <figure>
                <CardBack size="sm" count={12} />
                <figcaption>Card back</figcaption>
              </figure>
            </div>
          </section>
        </main>

        <div className={`${styles.aside} ${selected ? styles.asideOpen : ''}`}>
          {selected && (
            <button
              type="button"
              className={styles.close}
              onClick={() => setSelected(null)}
              aria-label="Close details"
            >
              ×
            </button>
          )}
          <CardInspector cardId={inspected} />
        </div>
      </div>

      <dialog ref={glossary} className={styles.dialog} aria-labelledby="glossary-title">
        <div className={styles.dialogHead}>
          <h2 id="glossary-title">Glossary</h2>
          <button type="button" className={styles.chip} onClick={() => glossary.current?.close()}>
            Close
          </button>
        </div>
        <dl className={styles.glossary}>
          {GLOSSARY.map((g) => (
            <div key={g.id}>
              <dt>{g.term}</dt>
              <dd>{g.text}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </div>
  );
}
