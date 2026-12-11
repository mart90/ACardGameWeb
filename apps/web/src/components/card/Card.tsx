import { cardFace, typeLine } from '@acg/content';
import type { CSSProperties, MouseEventHandler } from 'react';
import { SwordIcon, TypeIcon } from '../icons/Icons';
import { CARD_ART } from './art';
import classic from './Card.module.css';
import { useCardStyle, type CardStyle } from './cardStyle';
import { NAME_SIZES, nameScale, useNameSize } from './nameSize';
import { RulesText } from './RulesText';
import cathedral from './styles/cathedral.module.css';
import heraldry from './styles/heraldry.module.css';
import ironbound from './styles/ironbound.module.css';
import manuscript from './styles/manuscript.module.css';

/** Type lines this long ("Unit — Legendary Cavalry") get a slightly smaller font to fit. */
const LONG_TYPE_LINE = 23;

/** Each style is a complete stylesheet for the same markup (same class names). */
const STYLESHEETS: Record<CardStyle, CSSModuleClasses> = {
  classic,
  manuscript,
  heraldry,
  ironbound,
  cathedral,
};

/** Width only: every size uses the same card design. */
export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

export interface CardProps {
  /** Engine card id. */
  cardId: string;
  size?: CardSize;
  /** Live values (e.g. on the battlefield). Shown green when above the printed value, red below. */
  power?: number;
  defense?: number;
  cost?: number | null;
  /** Live currency value (e.g. Alms if played right now). */
  value?: number;
  /** Interaction states. */
  playable?: boolean;
  selected?: boolean;
  targetable?: boolean;
  dimmed?: boolean;
  /** Small badge in the top-right corner, e.g. "×2" pool copies or worship counters. */
  badge?: string;
  onClick?: MouseEventHandler;
  onPointerEnter?: MouseEventHandler;
  onPointerLeave?: MouseEventHandler;
  className?: string;
  style?: CSSProperties;
}

/** Shorter rules text gets a larger font, so it stays readable on smaller cards. */
function textLengthClass(styles: CSSModuleClasses, text: string): string {
  if (text.length <= 60) return styles.textShort!;
  if (text.length <= 115) return styles.textMedium!;
  return styles.textLong!;
}

function deltaClass(
  styles: CSSModuleClasses,
  value: number | null | undefined,
  printed: number | null | undefined,
) {
  if (value === undefined || value === null || printed === undefined || printed === null) return '';
  if (value > printed) return styles.buffed!;
  if (value < printed) return styles.debuffed!;
  return '';
}

/**
 * A card face. Everything inside is sized relative to the card's width (container query units),
 * so the same layout works from the board up to the inspector.
 */
export function Card({
  cardId,
  size = 'md',
  power,
  defense,
  cost,
  value,
  playable,
  selected,
  targetable,
  dimmed,
  badge,
  onClick,
  onPointerEnter,
  onPointerLeave,
  className,
  style,
}: CardProps) {
  const { def, name, text } = cardFace(cardId);
  const art = CARD_ART[cardId];
  const cardStyle = useCardStyle();
  const styles = STYLESHEETS[cardStyle];
  // Long names get a smaller font, so they stay on one line.
  const [nameRef, nameSize] = useNameSize(name, cardStyle);
  const shownCost = cost === undefined ? def.cost : cost;
  const shownPower = power ?? def.power;
  const shownDefense = defense ?? def.defense;
  const isCreature = def.type === 'creature';
  // Variable currency has no printed value ("?") unless the game says what it is worth now.
  const shownValue = value ?? (def.value ? def.value : '?');

  const classes = [
    styles.card,
    styles[size],
    styles[def.type],
    playable && styles.playable,
    selected && styles.selected,
    targetable && styles.targetable,
    dimmed && styles.dimmed,
    onClick && styles.interactive,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const label = [
    name,
    shownCost !== null ? `cost ${shownCost}` : null,
    typeLine(def),
    isCreature ? `${shownPower} power, ${shownDefense} health` : null,
    def.type === 'currency' ? `worth ${shownValue}` : null,
    text,
  ]
    .filter(Boolean)
    .join('. ');

  const content = (
    <div className={styles.frame}>
      {/* Top-left: what the card is worth when played (currency only). */}
      {def.type === 'currency' && (
        <div className={styles.value} title="Value" data-value={shownValue}>
          {shownValue}
        </div>
      )}
      {/* Top-right: what it costs to buy. A lower cost is good news, so the delta is inverted. */}
      {shownCost !== null && (
        <div className={`${styles.cost} ${deltaClass(styles, def.cost, shownCost)}`} title="Cost">
          {shownCost}
        </div>
      )}

      <div className={styles.name}>
        <span
          ref={nameRef}
          style={nameSize === NAME_SIZES[0] ? undefined : { fontSize: `${nameScale(nameSize)}em` }}
        >
          {name}
        </span>
      </div>

      <div className={`${styles.art} ${art ? (styles.hasArt ?? '') : ''}`}>
        {art ? (
          <img
            className={styles.artImage}
            src={art.src}
            alt=""
            draggable={false}
            style={{ objectPosition: art.focus }}
          />
        ) : (
          <TypeIcon type={def.type} className={styles.artGlyph} />
        )}
        {badge && <div className={styles.badge}>{badge}</div>}
      </div>

      {text && (
        <div className={`${styles.text} ${textLengthClass(styles, text)}`}>
          <p>
            <RulesText text={text} />
          </p>
        </div>
      )}

      {/* Footer: creature stats flank the type line, so nothing overlaps the rules text. */}
      <div className={styles.footer}>
        {isCreature && (
          <div
            className={`${styles.stat} ${styles.power} ${deltaClass(styles, shownPower, def.power)}`}
          >
            <SwordIcon className={styles.statGlyph} />
            <span>{shownPower}</span>
          </div>
        )}
        <div
          className={styles.typeLine}
          data-long={typeLine(def).length >= LONG_TYPE_LINE ? '' : undefined}
        >
          {typeLine(def)}
        </div>
        {isCreature && (
          <div
            className={`${styles.stat} ${styles.defense} ${deltaClass(styles, shownDefense, def.defense)}`}
          >
            <span>{shownDefense}</span>
          </div>
        )}
      </div>
    </div>
  );

  return onClick ? (
    <button
      type="button"
      className={classes}
      style={style}
      aria-label={label}
      aria-pressed={selected}
      data-card-style={cardStyle}
      onClick={onClick}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {content}
    </button>
  ) : (
    <div
      className={classes}
      style={style}
      role="img"
      aria-label={label}
      data-card-style={cardStyle}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      {content}
    </div>
  );
}

/** The back of a card, for decks and the opponent's hand. */
export function CardBack({ size = 'md', count }: { size?: CardSize; count?: number }) {
  const styles = STYLESHEETS[useCardStyle()];
  return (
    <div className={`${styles.card} ${styles[size]} ${styles.back}`} aria-label="Face-down card">
      <div className={styles.backFrame}>
        <div className={styles.backEmblem} />
        {count !== undefined && <div className={styles.backCount}>{count}</div>}
      </div>
    </div>
  );
}
