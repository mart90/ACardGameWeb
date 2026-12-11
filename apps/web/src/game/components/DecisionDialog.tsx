import { cardText, optionLabel, promptText } from '@acg/content';
import type { InstanceId } from '@acg/engine';
import { useState } from 'react';
import type { Helpers } from '../hooks';
import type { Picker } from '../picking';
import { useGame } from '../store';
import battlefield from './Battlefield.module.css';
import { GameCard } from './GameCard';
import styles from './Overlays.module.css';

/** Option buttons for a decision whose choices aren't cards. */
function OptionButtons({ picker }: { picker: NonNullable<Picker> }) {
  const d = picker.decision;
  if (d.kind !== 'options') return null;
  return (
    <span className={battlefield.promptOptions}>
      {d.options.map((o) => (
        <button
          key={o}
          type="button"
          className={battlefield.promptOption}
          aria-pressed={picker.picked.includes(o)}
          onClick={() => picker.toggle(o)}
        >
          {optionLabel(d.prompt, o)}
        </button>
      ))}
    </span>
  );
}

/** "Click cards in your hand.", or null when the choice isn't between cards. */
function whereText(picker: NonNullable<Picker>): string | null {
  if (picker.decision.kind !== 'cards' || picker.where.length === 0) return null;
  return `${picker.instant ? 'Click a card' : 'Click cards'} in ${picker.where.join(' or ')}.`;
}

/** "Choose 1–3 · 2 selected", or null when a click answers. */
function countText(picker: NonNullable<Picker>): string | null {
  const d = picker.decision;
  if (d.kind !== 'cards' || picker.instant) return null;
  const range = d.min === d.max ? `${d.min}` : `${d.min}–${d.max}`;
  return `Choose ${range} · ${picker.picked.length} selected`;
}

/**
 * A decision answered on the board, front and centre over the battlefield: what to choose, where
 * the cards are, the options or a Confirm button. It can be hidden to see the board beneath it;
 * the battlefield header then keeps a compact version (DecisionPrompt) with a Show button.
 */
export function DecisionBanner({
  picker,
  onHide,
}: {
  picker: NonNullable<Picker>;
  onHide: () => void;
}) {
  const d = picker.decision;
  const count = countText(picker);
  const where = whereText(picker);
  return (
    <div className={battlefield.bannerWrap}>
      <section className={battlefield.banner} aria-label="Your choice">
        <div className={battlefield.bannerHead}>
          <span className={battlefield.bannerTitle}>Your choice</span>
          <button
            type="button"
            className={battlefield.bannerHide}
            onClick={onHide}
            title="Hide this to see the board (the header keeps it)"
          >
            Hide
          </button>
        </div>
        <p className={battlefield.bannerText}>{promptText(d.prompt)}</p>
        {(where || count) && (
          <p className={battlefield.bannerHint}>{[where, count].filter(Boolean).join(' ')}</p>
        )}
        <OptionButtons picker={picker} />
        {!picker.instant && (
          <button
            type="button"
            className={battlefield.bannerConfirm}
            disabled={!picker.main.action}
            onClick={picker.main.action}
          >
            {picker.main.label}
          </button>
        )}
      </section>
    </div>
  );
}

/**
 * A decision in the battlefield header: the prompt for cards picked where they are on screen, or
 * a hidden banner's prompt with a button to show it again.
 */
export function DecisionPrompt({
  picker,
  onShow,
}: {
  picker: NonNullable<Picker>;
  onShow?: () => void;
}) {
  const hint = [whereText(picker), countText(picker)].filter(Boolean).join(' ');
  return (
    <div className={battlefield.prompt} role="status">
      <span className={battlefield.promptText}>{promptText(picker.decision.prompt)}</span>
      {hint && <span className={battlefield.promptCount}>{hint}</span>}
      <OptionButtons picker={picker} />
      {onShow && (
        <button type="button" className={battlefield.promptOption} onClick={onShow}>
          Show
        </button>
      )}
    </div>
  );
}

/** The card picker: answers a decision whose cards come from a pile (discard, deck, shop pile). */
export function DecisionDialog({ h }: { h: Helpers }) {
  const d = h.view.decision!;
  const dispatch = useGame((s) => s.dispatch);
  const [picked, setPicked] = useState<(InstanceId | string)[]>([]);
  const sourceName = h.defIdOf(d.source) ? cardText(h.defIdOf(d.source)!).name : '';

  const toggle = (x: InstanceId | string) =>
    setPicked((cur) => {
      if (cur.includes(x)) return cur.filter((y) => y !== x);
      // Single choice: picking replaces the previous pick.
      if (d.max === 1) return [x];
      return cur.length < d.max ? [...cur, x] : cur;
    });

  const submit = (choice: (InstanceId | string)[]) =>
    dispatch(
      d.kind === 'cards'
        ? { type: 'decide', player: d.player, cards: choice as InstanceId[] }
        : { type: 'decide', player: d.player, options: choice as string[] },
    );

  // Revealed cards that are also choices are shown once, among the choices.
  const revealedOnly = (d.revealed ?? []).filter((iid) => !d.cards?.includes(iid));
  const valid = picked.length >= d.min && picked.length <= d.max;
  const singleOption = d.kind === 'options' && d.min === 1 && d.max === 1;
  const range = d.min === d.max ? `${d.min}` : `${d.min}–${d.max}`;

  return (
    <div className={styles.scrim}>
      <section
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-title"
      >
        <p className={styles.kicker}>{sourceName}</p>
        <h2 id="decision-title" className={styles.prompt}>
          {promptText(d.prompt)}
        </h2>

        {revealedOnly.length > 0 && (
          <div className={styles.revealed}>
            <span className={styles.label}>
              {d.kind === 'cards' ? 'Also revealed (not choosable)' : 'Revealed'}
            </span>
            <div className={styles.cardRow}>
              {revealedOnly.map((iid) => (
                <GameCard travels={false} key={iid} view={h.view} iid={iid} size="sm" />
              ))}
            </div>
          </div>
        )}

        {d.kind === 'cards' && (
          <>
            <span className={styles.label}>
              Choose {range} · {picked.length} selected
            </span>
            <div className={styles.cardRow}>
              {(d.cards ?? []).map((iid) => (
                <GameCard
                  travels={false}
                  key={iid}
                  view={h.view}
                  iid={iid}
                  size="md"
                  selected={picked.includes(iid)}
                  onClick={() => toggle(iid)}
                />
              ))}
            </div>
          </>
        )}

        {d.kind === 'options' && (
          <div className={styles.options}>
            {d.options.map((o) => (
              <button
                key={o}
                type="button"
                className={picked.includes(o) ? styles.primary : styles.secondary}
                aria-pressed={picked.includes(o)}
                onClick={() => (singleOption ? submit([o]) : toggle(o))}
              >
                {optionLabel(d.prompt, o)}
              </button>
            ))}
          </div>
        )}

        {!singleOption && (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.primary}
              disabled={!valid}
              onClick={() => submit(picked)}
            >
              {picked.length === 0 && d.min === 0 ? 'Choose none' : 'Confirm'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
