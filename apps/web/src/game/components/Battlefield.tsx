import { getCardDef, type GameView, type InstanceId, type LaneOutcome } from '@acg/engine';
import { useRef, useState, type ReactNode } from 'react';
import { cardText } from '@acg/content';
import { Card } from '../../components/card/Card';
import type { Helpers } from '../hooks';
import { DROP_TARGET_ATTR } from '../drag';
import { usePicker } from '../picking';
import { selectNames, useGame } from '../store';
import styles from './Battlefield.module.css';
import { DecisionBanner, DecisionPrompt } from './DecisionDialog';
import { GameCard } from './GameCard';

function outcomeText(o: LaneOutcome): { text: string; tone: 'blocked' | 'damage' | 'none' } {
  if (o.prevented) return { text: 'Prevented', tone: 'blocked' };
  if (o.blocked && o.damage > 0)
    return { text: `Blocked · overwhelms for ${o.damage}`, tone: 'damage' };
  if (o.blocked) return { text: 'Blocked', tone: 'blocked' };
  if (o.damage > 0) return { text: `${o.damage} damage`, tone: 'damage' };
  return { text: 'No damage', tone: 'none' };
}

/**
 * The centre of the board: combat lanes during combat, the turn's played cards otherwise. A slim
 * header shows whose turn it is, with `corner` (log and menu buttons) on the right.
 *
 * Its background (Battlefield.module.css) is Paolo Uccello, The Battle of San Romano (c. 1435-40),
 * Uffizi, Florence. Public domain:
 * https://commons.wikimedia.org/wiki/File:Battle_of_San_Romano,_by_Paolo_Uccello_(Uffizi_Gallery,_Florence).jpg
 */
export function Battlefield({ h, corner }: { h: Helpers; corner?: ReactNode }) {
  const { view, me, them } = h;
  const names = useGame(selectNames);
  const selected = useGame((s) => s.selected);
  const previewLanes = useGame((s) => s.previewLanes);
  const dispatch = useGame((s) => s.dispatch);
  // Lane outcomes if the selected card were played on the hovered target, for the view they were
  // made from. Once the view changes (the card was played, or anything else happened) the
  // preview no longer applies: playing the card doesn't always end the hover, since the card is
  // no longer a target.
  const [hovered, setPreview] = useState<{ view: GameView; lanes: LaneOutcome[] } | null>(null);
  // The target being hovered: an answer for one that's no longer hovered is ignored.
  const hovering = useRef<InstanceId | null>(null);
  const picker = usePicker(h);
  const combat = view.combat;
  // A choice between options is made in a banner over the battlefield. It can be hidden to see
  // the board; a new decision shows it again. Cards already on screen are picked where they are,
  // with only the header's prompt.
  const inBanner = picker?.decision.kind === 'options';
  const decisionKey = picker ? `${picker.decision.source}/${picker.decision.prompt}` : null;
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);
  const bannerHidden = decisionKey !== null && hiddenFor === decisionKey;
  const banner = picker && inBanner && !bannerHidden && (
    <DecisionBanner picker={picker} onHide={() => setHiddenFor(decisionKey)} />
  );

  // Targeting: which battlefield cards the selected hand card can be played on.
  const targetPlays =
    selected === null ? [] : h.playsOf(selected).filter((p) => p.target !== undefined);
  const targetable = new Set(targetPlays.map((p) => p.target!));
  // A unit blocking an attacker can be aimed at the attacker's whole lane, not just the card.
  const blocking =
    selected !== null && view.cards[selected] !== undefined
      ? getCardDef(view.cards[selected].defId).type === 'creature'
      : false;
  const lanePlay = (attacker: InstanceId) =>
    blocking && combat?.attackers.includes(attacker)
      ? targetPlays.find((p) => p.target === attacker)
      : undefined;

  // Hovering a target previews the lanes as if the selected card were played on it.
  const hoverTarget = (iid: InstanceId, play: (typeof targetPlays)[number], on: boolean) => {
    hovering.current = on ? iid : null;
    if (!on) return setPreview(null);
    void previewLanes(play).then((lanes) => {
      if (hovering.current === iid) setPreview(lanes ? { view, lanes } : null);
    });
  };

  const cardProps = (iid: InstanceId) => {
    const play = targetPlays.find((p) => p.target === iid);
    return {
      view,
      iid,
      size: 'sm' as const,
      targetable: targetable.has(iid),
      dropTarget: play !== undefined,
      dimmed: selected !== null && !targetable.has(iid),
      onClick: play ? () => dispatch(play) : undefined,
      // An attacker whose lane is the target leaves the hover to the lane (it's inside it).
      onHoverChange:
        play && !lanePlay(iid) ? (on: boolean) => hoverTarget(iid, play, on) : undefined,
      // A decision answered on the board picks from here instead.
      ...picker?.cardProps(iid),
    };
  };

  const header = (
    <div className={styles.head}>
      {picker && (!inBanner || bannerHidden) ? (
        <DecisionPrompt picker={picker} onShow={inBanner ? () => setHiddenFor(null) : undefined} />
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
    const myTurn = view.turnPlayer === me;
    const turnPlayer = view.players[view.turnPlayer];
    // On your turn, what your opponent did on theirs.
    const theirLast = myTurn ? view.players[them].lastTurn : null;
    return (
      <section className={styles.field} aria-label="Battlefield">
        {header}
        <div className={styles.idle}>
          <p className={styles.idleTitle}>{myTurn ? 'Your turn' : `${names[them]}'s turn`}</p>
          <p className={styles.idleHint}>
            {!myTurn
              ? `${names[them]} is playing their turn.`
              : view.players[me].attackedThisTurn
                ? 'You have attacked this turn. Keep buying, or end your turn.'
                : 'Play a unit or a permanent support to attack. Buy and play cards in any order.'}
          </p>
          <TurnCards
            label="This turn"
            played={turnPlayer.played.map((iid) => (
              <GameCard key={iid} view={view} iid={iid} size="xs" />
            ))}
            bought={turnPlayer.bought}
          />
          {theirLast && (
            <TurnCards
              label={`${names[them]}'s last turn`}
              played={theirLast.played.map((id, i) => (
                <NamedCard key={`${i}-${id}`} id={id} />
              ))}
              bought={theirLast.bought}
            />
          )}
        </div>
        {banner}
      </section>
    );
  }

  const iAttack = combat.attacker === me;
  const preview = hovered?.view === view && selected !== null ? hovered.lanes : null;
  const supportsOf = (p: 0 | 1) =>
    view.players[p].battlefield.filter(
      (iid) =>
        view.cards[iid] &&
        !combat.attackers.includes(iid) &&
        !Object.values(combat.blockers).some((b) => b.includes(iid)) &&
        !Object.values(combat.attachments).some((a) => a.includes(iid)),
    );

  // Resolved instant supports, out of play until combat ends.
  const resolvedOf = (p: 0 | 1) => combat.setAside.filter((iid) => view.cards[iid]?.owner === p);

  // A creature with its attached supports behind it: each shows its header above the creature,
  // and comes to the front while hovered.
  const creatureStack = (iid: InstanceId) => (
    <div key={iid} className={styles.stack}>
      {(combat.attachments[iid] ?? []).map((a) => (
        <div key={a} className={styles.attached}>
          <GameCard {...cardProps(a)} />
        </div>
      ))}
      <div className={styles.host}>
        <GameCard {...cardProps(iid)} />
      </div>
      {view.derived.creatures[iid]?.unblockable && <span className={styles.flag}>Unblockable</span>}
      {view.derived.creatures[iid]?.devotion && <span className={styles.flag}>Devotion</span>}
      {view.cards[iid]?.printedId && (
        <span className={styles.flag} title="A copy of this unit until it leaves play">
          {cardText(view.cards[iid].printedId).name}
        </span>
      )}
    </div>
  );

  return (
    <section className={`${styles.field} ${styles.inCombat}`} aria-label="Battlefield">
      {header}
      <div className={styles.combatGrid}>
        <div className={styles.supportColumn}>
          <SupportRow
            h={h}
            ids={supportsOf(them)}
            resolved={resolvedOf(them)}
            label="Their supports"
            cardProps={cardProps}
          />
          <SupportRow
            h={h}
            ids={supportsOf(me)}
            resolved={resolvedOf(me)}
            label="Your supports"
            cardProps={cardProps}
          />
        </div>
        <div className={styles.lanes}>
          {combat.attackers.length === 0 && (
            <p className={styles.noAttackers}>No attacking units yet.</p>
          )}
          {combat.attackers.map((attacker) => {
            const blockers = combat.blockers[attacker] ?? [];
            const outcome =
              preview?.find((l) => l.attacker === attacker) ??
              view.derived.lanes.find((l) => l.attacker === attacker);
            const live = outcome ? outcomeText(outcome) : null;
            const top = iAttack ? blockers : [attacker];
            const bottom = iAttack ? [attacker] : blockers;
            const drop = lanePlay(attacker);
            return (
              <div
                key={attacker}
                className={`${styles.lane} ${drop ? styles.laneTarget : ''}`}
                {...(drop ? { [DROP_TARGET_ATTR]: attacker } : {})}
                onPointerEnter={drop ? () => hoverTarget(attacker, drop, true) : undefined}
                onPointerLeave={drop ? () => hoverTarget(attacker, drop, false) : undefined}
              >
                <div className={styles.side}>{top.map(creatureStack)}</div>
                {/* The middle row is always there, so each side stays on its own row. */}
                {live ? (
                  <div
                    className={`${styles.outcome} ${styles[live.tone]} ${preview ? styles.previewing : ''}`}
                    title={
                      outcome
                        ? `Power ${outcome.power} vs blockers' health ${outcome.blockDefense}; health ${outcome.defense} vs blockers' power ${outcome.blockPower}`
                        : undefined
                    }
                  >
                    {preview && '→ '}
                    {live.text}
                  </div>
                ) : (
                  <div />
                )}
                <div className={styles.side}>{bottom.map(creatureStack)}</div>
              </div>
            );
          })}
        </div>
      </div>
      {banner}
    </section>
  );
}

type CardPropsFn = (iid: InstanceId) => Parameters<typeof GameCard>[0];

/** A card shown by name (it may since have moved somewhere hidden): hover to inspect. */
function NamedCard({ id }: { id: string }) {
  const hover = useGame((s) => s.hover);
  return (
    <Card
      cardId={id}
      size="xs"
      onPointerEnter={() => hover({ defId: id })}
      onPointerLeave={() => hover(null)}
    />
  );
}

/** A turn's plays and buys, side by side. Nothing when there are neither. */
function TurnCards({
  label,
  played,
  bought,
}: {
  label: string;
  played: ReactNode[];
  bought: string[];
}) {
  if (played.length === 0 && bought.length === 0) return null;
  return (
    <section className={styles.turnCards} aria-label={label}>
      <span className={styles.turnLabel}>{label}</span>
      <div className={styles.turnGroups}>
        {played.length > 0 && (
          <div>
            <span className={styles.label}>Played</span>
            <div className={styles.row}>{played}</div>
          </div>
        )}
        {bought.length > 0 && (
          <div>
            <span className={styles.label}>Bought</span>
            <div className={styles.row}>
              {bought.map((id, i) => (
                <NamedCard key={`${i}-${id}`} id={id} />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** A player's supports in play, then their resolved instants (dimmed: no longer in play). */
function SupportRow({
  ids,
  resolved,
  label,
  cardProps,
}: {
  h: Helpers;
  ids: InstanceId[];
  resolved: InstanceId[];
  label: string;
  cardProps: CardPropsFn;
}) {
  if (ids.length === 0 && resolved.length === 0) return <div className={styles.supportsEmpty} />;
  return (
    <div className={styles.supports}>
      <span className={styles.label}>{label}</span>
      <div className={styles.row}>
        {ids.map((iid) => (
          <GameCard key={iid} {...cardProps(iid)} size="xs" />
        ))}
        {resolved.map((iid) => (
          <span key={iid} title="Resolved: out of play until combat ends">
            <GameCard {...cardProps(iid)} size="xs" dimmed />
          </span>
        ))}
      </div>
    </div>
  );
}
