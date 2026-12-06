import { cardFace, glossaryFor, typeLine } from '@acg/content';
import { CARD_ART } from '../card/art';
import { Card } from '../card/Card';
import styles from './CardInspector.module.css';

/**
 * Large view of one card with its details and the glossary entries it uses. Used by the gallery
 * now, and as the hover inspector in the game.
 */
export function CardInspector({ cardId }: { cardId: string | null }) {
  if (!cardId) {
    return (
      <aside className={styles.inspector} aria-live="polite">
        <p className={styles.empty}>Hover or select a card to inspect it.</p>
      </aside>
    );
  }

  const { def, name, text } = cardFace(cardId);
  const glossary = glossaryFor(def, text);
  const art = CARD_ART[cardId];
  const facts = [
    def.cost === null ? 'Cannot be bought' : `Costs ${def.cost}`,
    def.poolCopies > 0
      ? `${def.poolCopies} ${def.poolCopies === 1 ? 'copy' : 'copies'} in the ${def.cost}-cost shop pile`
      : def.cost === null
        ? 'Only gained through other cards'
        : 'Always available in the basic supply',
  ];

  return (
    <aside className={styles.inspector} aria-live="polite" aria-label={`${name} details`}>
      <Card cardId={cardId} size="lg" />
      <div className={styles.details}>
        <h2 className={styles.title}>{name}</h2>
        <p className={styles.typeLine}>{typeLine(def)}</p>
        <ul className={styles.facts}>
          {facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        {glossary.length > 0 && (
          <dl className={styles.glossary}>
            {glossary.map((g) => (
              <div key={g.id}>
                <dt>{g.term}</dt>
                <dd>{g.text}</dd>
              </div>
            ))}
          </dl>
        )}
        {art && (
          <p className={styles.credit}>
            Art:{' '}
            <a href={art.url} target="_blank" rel="noreferrer">
              {art.credit}
            </a>
          </p>
        )}
      </div>
    </aside>
  );
}
