import { cardText } from '@acg/content';
import {
  getAbility,
  DEFAULT_RULES,
  getCardDef,
  TIERS,
  type RefreshPayment,
  type Tier,
  type TurnEffect,
} from '@acg/engine';
import { useState } from 'react';
import type { Helpers } from '../hooks';
import { usePicker } from '../picking';
import { useGame } from '../store';
import { GameCard } from './GameCard';
import styles from './Market.module.css';
import { PileViewer } from './PileViewer';
import { Price } from './Price';

/** How a refresh is paid for: free, or the price in currency or life. */
function paymentLabel(payment: RefreshPayment) {
  if (payment === 'free') return 'free';
  const price = DEFAULT_RULES.paidRefresh;
  return payment === 'currency' ? (
    <Price amount={price.currency} />
  ) : (
    <Price amount={price.life} kind="life" />
  );
}

function effectText(e: TurnEffect): string {
  switch (e.kind) {
    case 'shopDiscount':
      return `Shop cards cost ${e.amount} less`;
    case 'shopLevel':
      return `Shop is level ${e.level}`;
    case 'freeTrade':
      return 'Free trade: buy from shop discard piles';
  }
}

/** The viewer's shop, the basic supply, and shop management. */
export function Market({ h }: { h: Helpers }) {
  const { view, me } = h;
  const dispatch = useGame((s) => s.dispatch);
  const explainRefusal = useGame((s) => s.explainRefusal);
  const preferred = useGame((s) => s.preferredTier[me]);
  const setPreferred = useGame((s) => s.setPreferredTier);
  const hover = useGame((s) => s.hover);
  const [discardTier, setDiscardTier] = useState<Tier | null>(null);
  const picker = usePicker(h);

  const mine = view.players[me];
  const level = view.derived.effectiveShopLevel[me];
  // The preferred pile, clamped to what's allowed right now (Breakthrough can lower the level).
  const tier = Math.min(preferred, level) as Tier;
  const payments = view.derived.refreshPayments;
  const myTurn = view.turnPlayer === me && !view.combat && !view.decision;
  const canRefresh = (payment: RefreshPayment) =>
    h.can((a) => a.type === 'refreshShop' && a.tier === tier && a.payment === payment);
  const upgradeCost = view.derived.upgradeCost[me];
  const leader = mine.leader === null ? undefined : h.defIdOf(mine.leader);
  const worship = leader ? getAbility(leader)?.worship : undefined;
  const freeTrade = view.turnEffects.some((e) => e.kind === 'freeTrade') && view.turnPlayer === me;

  const buy = (iid: number) => {
    const action = { type: 'buyShopCard' as const, player: me, iid };
    if (h.can((a) => a.type === 'buyShopCard' && a.iid === iid)) dispatch(action);
    else explainRefusal(action, "You can't buy that now");
  };
  const buyBasic = (cardId: string) => {
    const action = { type: 'buyBasic' as const, player: me, cardId };
    if (h.can((a) => a.type === 'buyBasic' && a.cardId === cardId)) dispatch(action);
    else explainRefusal(action, "You can't buy that now");
  };

  return (
    <aside className={styles.market} aria-label="Market">
      <header className={styles.head}>
        <h2>Shop</h2>
        <span className={styles.level}>
          Level {level}
          {level !== mine.shopLevel && <em> (this turn)</em>}
        </span>
      </header>

      <div className={styles.cards}>
        {mine.shop.length === 0 && <p className={styles.empty}>Empty until you refresh.</p>}
        {mine.shop.map((iid) => (
          <GameCard
            key={iid}
            view={view}
            iid={iid}
            size="sm"
            playable={h.can((a) => a.type === 'buyShopCard' && a.iid === iid)}
            onClick={() => buy(iid)}
            {...picker?.cardProps(iid)}
          />
        ))}
      </div>

      <div className={styles.buttons}>
        {['silver', 'gold'].map((id) => {
          const def = getCardDef(id);
          return (
            <button
              key={id}
              type="button"
              className={`${styles.button} ${styles.supply}`}
              disabled={!h.can((a) => a.type === 'buyBasic' && a.cardId === id)}
              onClick={() => buyBasic(id)}
              onPointerEnter={() => hover({ defId: id })}
              onPointerLeave={() => hover(null)}
            >
              <span>
                Buy {cardText(id).name} · <Price amount={def.cost!} />
              </span>
              <small>
                worth <Price amount={def.value ?? 0} />
              </small>
            </button>
          );
        })}
      </div>

      <div className={styles.section}>
        <span className={styles.label}>Refresh from pile</span>
        <div className={styles.tiers} role="radiogroup" aria-label="Refresh pile">
          {TIERS.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={t === tier}
              disabled={t > level}
              className={styles.tier}
              onClick={() => setPreferred(me, t)}
              title={`${view.shopPileCounts[t]} cards left`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className={styles.buttons}>
          {(payments.length ? payments : (['free'] as RefreshPayment[])).map((payment) => (
            <button
              key={payment}
              type="button"
              className={styles.button}
              disabled={!myTurn || !canRefresh(payment)}
              onClick={() => dispatch({ type: 'refreshShop', player: me, tier, payment })}
            >
              Refresh · {paymentLabel(payment)}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          disabled={!h.can((a) => a.type === 'upgradeShop')}
          onClick={() => dispatch({ type: 'upgradeShop', player: me })}
        >
          {mine.shopLevel >= 7 ? (
            'Shop at max level'
          ) : (
            <>
              Upgrade to level {mine.shopLevel + 1} · <Price amount={upgradeCost} />
            </>
          )}
        </button>
        {worship && (
          <button
            type="button"
            className={styles.button}
            disabled={!h.can((a) => a.type === 'worship')}
            onClick={() => dispatch({ type: 'worship', player: me })}
          >
            Worship · <Price amount={worship.cost} />
          </button>
        )}
      </div>

      {view.turnEffects.length > 0 && view.turnPlayer === me && (
        <ul className={styles.effects}>
          {view.turnEffects.map((e, i) => (
            <li key={i}>{effectText(e)}</li>
          ))}
        </ul>
      )}

      <div className={styles.section}>
        <span className={styles.label}>Shop piles · discards</span>
        <div className={styles.piles}>
          {TIERS.map((t) => (
            <button
              key={t}
              type="button"
              className={`${styles.pile} ${freeTrade && t <= level ? styles.pileTrade : ''}`}
              onClick={() => setDiscardTier(t)}
              title={`${t}-cost pile: ${view.shopPileCounts[t]} face down, ${view.shopDiscards[t].length} discarded`}
            >
              <strong>{t}</strong>
              <span>{view.shopPileCounts[t]}</span>
              <span className={styles.pileDiscard}>{view.shopDiscards[t].length}</span>
            </button>
          ))}
        </div>
      </div>

      {discardTier !== null && (
        <PileViewer
          h={h}
          title={`${discardTier}-cost shop discard pile`}
          ids={view.shopDiscards[discardTier]}
          onClose={() => setDiscardTier(null)}
          buyable={(iid) => h.can((a) => a.type === 'buyFromShopDiscard' && a.iid === iid)}
          onBuy={(iid) => dispatch({ type: 'buyFromShopDiscard', player: me, iid })}
        />
      )}
    </aside>
  );
}
