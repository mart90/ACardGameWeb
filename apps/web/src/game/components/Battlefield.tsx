import { cardText } from '@acg/content';
import type { InstanceId, LaneOutcome } from '@acg/engine';
import { useRef, useState, type ReactNode } from 'react';
import type { Helpers } from '../hooks';
import { usePicker } from '../picking';
import { selectNames, useGame } from '../store';
import styles from './Battlefield.module.css';
import { DecisionPrompt } from './DecisionDialog';
import { GameCard } from './GameCard';

function outcomeText(o: LaneOutcome): { text: string; tone: 'blocked' | 'damage' | 'none' } {
  if (o.prevented) return { text: 'Prevented', tone: 'blocked' };
  if (o.blocked && o.damage > 0) return { text: `Blocked · tramples ${o.damage}`, tone: 'damage' };
  if (o.blocked) return { text: 'Blocked', tone: 'blocked' };
  if (o.damage > 0) return { text: `${o.damage} damage`, tone: 'damage' };
  return { text: 'No damage', tone: 'none' };
}

/**
 * The centre of the board: combat lanes during combat, the turn's played cards otherwise. A slim
 * header shows whose turn it is, with `corner` (log and menu buttons) on the right.
 */
export function Battlefield({ h, corner }: { h: Helpers; corner?: ReactNode }) {
  const { view, me, them } = h;
  const names = useGame(selectNames);
  const selected = useGame((s) => s.selected);
  const previewLanes = useGame((s) => s.previewLanes);
  const dispatch = useGame((s) => s.dispatch);
  const [preview, setPreview] = useState<LaneOutcome[] | null>(null);
  // The target being hovered: an answer for one that's no longer hovered is ignored.
  const hovering = useRef<InstanceId | null>(null);
  const picker = usePicker(h);
  const combat = view.combat;

  // Targeting: which battlefield cards the selected hand card can be played on.
  const targetPlays =
    selected === null ? [] : h.playsOf(selected).filter((p) => p.target !== undefined);
  const targetable = new Set(targetPlays.map((p) => p.target!));

  const cardProps = (iid: InstanceId) => {
    const play = targetPlays.find((p) => p.target === iid);
    return {
      view,
      iid,
      size: 'sm' as const,
      targetable: targetable.has(iid),
      dimmed: selected !== null && !targetable.has(iid),
      onClick: play ? () => dispatch(play) : undefined,
      onHoverChange: play
        ? (on: boolean) => {
            hovering.current = on ? iid : null;
            if (!on) return setPreview(null);
            void previewLanes(play).then((lanes) => {
              if (hovering.current === iid) setPreview(lanes);
            });
          }
        : undefined,
      // A decision answered on the board picks from here instead.
      ...picker?.cardProps(iid),
    };
  };

  const header = (
    <div className={styles.head}>
      {picker ? (
        <DecisionPrompt picker={picker} />
      ) : (
        <span className={styles.turnInfo}>
          <strong>{names[view.turnPlayer]}</strong>&apos;s turn · round{' '}
          {Math.ceil(view.turnNumber / 2)}
          {combat && (
            <span className={styles.combatBadge}>Combat · {names[combat.attacker]} attacks</span>
          )}
        </span>
      )}
      {corner}
    </div>
  );

  if (!combat) {
    const turnPlayer = view.players[view.turnPlayer];
    return (
      <section className={styles.field} aria-label="Battlefield">
        {header}
        <div className={styles.idle}>
          <p className={styles.idleTitle}>
            {view.turnPlayer === me ? 'Your turn' : "Opponent's turn"}
          </p>
          <p className={styles.idleHint}>
            {view.players[me].attackedThisTurn
              ? 'You have attacked this turn. Keep buying, or end your turn.'
              : 'Play a creature or a permanent support to attack. Buy and play cards in any order.'}
          </p>
          {turnPlayer.played.length > 0 && (
            <div className={styles.played}>
              <span className={styles.label}>Played this turn</span>
              <div className={styles.row}>
                {turnPlayer.played.map((iid) => (
                  <GameCard key={iid} view={view} iid={iid} size="xs" />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  const iAttack = combat.attacker === me;
  const lanes = preview ?? view.derived.lanes;
  const supportsOf = (p: 0 | 1) =>
    view.players[p].battlefield.filter(
      (iid) =>
        view.cards[iid] &&
        !combat.attackers.includes(iid) &&
        !Object.values(combat.blockers).some((b) => b.includes(iid)) &&
        !Object.values(combat.attachments).some((a) => a.includes(iid)),
    );

  const creatureStack = (iid: InstanceId) => (
    <div key={iid} className={styles.stack}>
      <GameCard {...cardProps(iid)} />
      <Attachments h={h} host={iid} cardProps={cardProps} />
    </div>
  );

  return (
    <section className={`${styles.field} ${styles.inCombat}`} aria-label="Battlefield">
      {header}
      <div className={styles.combatGrid}>
        <div className={styles.supportColumn}>
          <SupportRow h={h} ids={supportsOf(them)} label="Their supports" cardProps={cardProps} />
          <SupportRow h={h} ids={supportsOf(me)} label="Your supports" cardProps={cardProps} />
        </div>
        <div className={styles.lanes}>
          {combat.attackers.length === 0 && (
            <p className={styles.noAttackers}>No attacking creatures yet.</p>
          )}
          {combat.attackers.map((attacker) => {
            const blockers = combat.blockers[attacker] ?? [];
            const outcome = lanes.find((l) => l.attacker === attacker);
            const live = outcome ? outcomeText(outcome) : null;
            const top = iAttack ? blockers : [attacker];
            const bottom = iAttack ? [attacker] : blockers;
            return (
              <div key={attacker} className={styles.lane}>
                <div className={styles.side}>{top.map(creatureStack)}</div>
                {live && (
                  <div
                    className={`${styles.outcome} ${styles[live.tone]} ${preview ? styles.previewing : ''}`}
                    title={
                      outcome
                        ? `Power ${outcome.power} vs blockers' defense ${outcome.blockDefense}; defense ${outcome.defense} vs blockers' power ${outcome.blockPower}`
                        : undefined
                    }
                  >
                    {preview && '→ '}
                    {live.text}
                  </div>
                )}
                <div className={styles.side}>{bottom.map(creatureStack)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

type CardPropsFn = (iid: InstanceId) => Parameters<typeof GameCard>[0];

function SupportRow({
  ids,
  label,
  cardProps,
}: {
  h: Helpers;
  ids: InstanceId[];
  label: string;
  cardProps: CardPropsFn;
}) {
  if (ids.length === 0) return <div className={styles.supportsEmpty} />;
  return (
    <div className={styles.supports}>
      <span className={styles.label}>{label}</span>
      <div className={styles.row}>
        {ids.map((iid) => (
          <GameCard key={iid} {...cardProps(iid)} size="xs" />
        ))}
      </div>
    </div>
  );
}

/** Supports attached to a creature, as compact chips (hover to inspect). */
function Attachments({
  h,
  host,
  cardProps,
}: {
  h: Helpers;
  host: InstanceId;
  cardProps: CardPropsFn;
}) {
  const hover = useGame((s) => s.hover);
  const attached = h.view.combat?.attachments[host] ?? [];
  const unblockable = h.view.derived.creatures[host]?.unblockable;
  if (attached.length === 0 && !unblockable) return null;
  return (
    <ul className={styles.attachments}>
      {unblockable && <li className={styles.flag}>Unblockable</li>}
      {attached.map((iid) => {
        const defId = h.defIdOf(iid);
        const props = cardProps(iid);
        return (
          <li key={iid}>
            <button
              type="button"
              className={`${styles.chip} ${props.targetable ? styles.chipTarget : ''} ${props.selected ? styles.chipSelected : ''}`}
              onPointerEnter={() => defId && hover({ defId, iid })}
              onPointerLeave={() => hover(null)}
              onClick={props.onClick}
            >
              {defId ? cardText(defId).name : 'Support'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
