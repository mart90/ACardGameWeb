import { cardText, optionLabel, promptText } from '@acg/content';
import type { InstanceId } from '@acg/engine';
import { useState } from 'react';
import type { Helpers } from '../hooks';
import type { Picker } from '../picking';
import { useGame } from '../store';
import battlefield from './Battlefield.module.css';
import { GameCard } from './GameCard';
import styles from './Overlays.module.css';

/**
 * The prompt of a decision answered on the board, shown in the battlefield header: what to
 * choose, how many are picked, and option buttons for choices that aren't cards.
 */
export function DecisionPrompt({ picker }: { picker: NonNullable<Picker> }) {
  const d = picker.decision;
  const range = d.min === d.max ? `${d.min}` : `${d.min}–${d.max}`;
  return (
    <div className={battlefield.prompt} role="status">
      <span className={battlefield.promptText}>{promptText(d.prompt)}</span>
      {d.kind === 'cards' && !picker.instant && (
        <span className={battlefield.promptCount}>
          Choose {range} · {picker.picked.length} selected
        </span>
      )}
      {d.kind === 'options' && (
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
        <h2 id="decision-title">{promptText(d.prompt)}</h2>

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
