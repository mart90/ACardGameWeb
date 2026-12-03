# Card catalog (legacy v0.4)

This catalog is taken directly from `../ACardGame/ACardGameLibrary/Cards/CardLibrary.cs`.

- **Copies** is how many of the card are in the shop pool.
- **P/H** is power/health.
- ⚠ marks a card whose code doesn't match its text, or which has a bug. Details are in
  [04-issues-and-design-notes.md](04-issues-and-design-notes.md).

The `.pdn` art templates in `Content/pdn/` are **stale**. They include cards that have since been
removed or renamed (Harvest, Medicine, Predict, Royal wedding, Shield, Spearman, Training, …), so
don't use them as a source.

Names and theme are **placeholders**. A full retheme is planned, so treat every name below as a
working label for a mechanic.

## Pool summary

| Cost      | Distinct | Copies  | Leaders | Units | Supports | Actions | Currency |
| --------- | -------- | ------- | ------- | ----- | -------- | ------- | -------- |
| 2         | 16       | 28      | 4       | 4     | 4        | 3       | 1        |
| 3         | 16       | 28      | 4       | 4     | 3        | 4       | 1        |
| 4         | 16       | 28      | 4       | 5     | 3        | 4       | 0        |
| 5         | 14       | 26      | 2       | 4     | 5        | 3       | 0        |
| 6         | 14       | 24      | 4       | 4     | 3        | 3       | 0        |
| 7         | 13       | 24      | 1       | 4     | 4        | 3       | 1        |
| **Total** | **89**   | **158** | 19      | 25    | 22       | 20      | 3        |

Outside the pool: Silver, Gold (basic supply), and Sauron (only gained through the Ring of power).

## Basic supply

| Name   | Cost | Value | Text                        |
| ------ | ---- | ----- | --------------------------- |
| Silver | 3    | 1     | Starting hand is 4 of these |
| Gold   | 6    | 2     | —                           |

## Currency

| Cost | Name         | Copies | Text                                                                                                 | Notes                                                                                                  |
| ---- | ------------ | ------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 2    | Cobalt       | 2      | Value = opponent's shop level − your shop level + 1 (if positive).                                   | Catch-up economy. The `CurrencyValue` field is never set, so it reads as 0 to the bot and Black market |
| 3    | Black market | 2      | Value = the highest-value currency you've played this turn. Exile the currency you used to buy this. | ⚠ The on-buy exile crashes if fewer than 3 currencies were played and they don't cover the cost        |
| 7    | Diamond      | 2      | Worth 3. When you play this, lose 2 life.                                                            | ⚠ The life loss doesn't check for a loss                                                               |

## Leaders

Leaders are persistent passive effects. Playing a new leader removes the old one from the game.

| Cost | Name            | Text                                                                      | Notes                                                                                     |
| ---- | --------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 2    | Marcus Aurelius | +1 free shop refresh at the start of each turn.                           |                                                                                           |
| 2    | Cleopatra       | At the start of your turn, gain 1 life.                                   |                                                                                           |
| 2    | Julius Caesar   | Each combat, just before it resolves, you may give a unit +1/+1.          | Triggers on either player's combat. Prompts for input                                     |
| 2    | Alexander       | When you play a support card, draw a card.                                | Doesn't trigger Socrates                                                                  |
| 3    | Osama Bin Laden | Whenever a source would deal damage to your opponent, it deals 1 more.    | Only on the owner's turn. **Must be renamed in the retheme**                              |
| 3    | Thomas Aquinas  | When you buy a card, gain 3 life.                                         | Includes Silver and Gold                                                                  |
| 3    | Charlemagne     | When attacking, the second unit you play can't be blocked (not Champion). | ⚠ Also counts units played while defending                                                |
| 3    | Gandhi          | When you are attacked, gain 2 life and draw a card.                       |                                                                                           |
| 4    | Adam Smith      | When you buy a currency card, put it into your hand.                      |                                                                                           |
| 4    | Moses           | Draw 1 extra card at the end of your turn.                                | ⚠ Its listener is named "Thomas Aquinas", so leader replacement removes the wrong effect  |
| 4    | Socrates        | When a card effect makes you draw, draw 1 more.                           | Relies on effects raising a "drawing" event, which some don't                             |
| 4    | Genghis Khan    | Your cavalry have +2/+1.                                                  |                                                                                           |
| 5    | Napoleon        | Your units have +2 power.                                                 |                                                                                           |
| 5    | Albert Einstein | When you play an action costing 4 or less, you may resolve it twice.      | Complex queued-copy implementation                                                        |
| 6    | Victoria        | When you buy a card, put it into your hand.                               |                                                                                           |
| 6    | Joan of Arc     | Your defending units have +5 power.                                       | ⚠ **Never works**: the listener only fires on the owner's turn, when they're the attacker |
| 6    | Elizabeth       | When you play an action card, draw a card.                                |                                                                                           |
| 6    | Beethoven       | Cards in your shop cost 2 less.                                           | ⚠ Mutates `card.Cost`, so bought cards stay 2 cheaper forever                             |
| 7    | Eva             | Spend 5 currency to worship: add a counter. At 10 counters, you win.      | Alternate win condition. Needs a dedicated button                                         |

## Units

| Cost | Name         | Subtypes           | P/H  | Text                                                                                                                             | Notes                                                                                                                                   |
| ---- | ------------ | ------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 2    | Thief        | —                  | 1/1  | At end of combat, if this dealt damage, the opponent discards a random card.                                                     | ⚠ Crashes if the opponent's hand is empty                                                                                               |
| 2    | Swordsman    | Infantry           | 2/2  | —                                                                                                                                | Vanilla                                                                                                                                 |
| 2    | Squire       | Infantry           | 1/2  | On play: you may give another unit +1/+1.                                                                                        |                                                                                                                                         |
| 2    | Scout        | Cavalry            | 2/1  | On play: look at the opponent's hand.                                                                                            |                                                                                                                                         |
| 3    | Horseman     | Cavalry            | 3/2  | —                                                                                                                                | Vanilla                                                                                                                                 |
| 3    | Assassin     | Infantry           | 5/1  | Can't block. When successfully blocked, exile it.                                                                                | The exile is hard-coded by name in combat resolution                                                                                    |
| 3    | Arrow runner | Infantry           | 2/1  | On play: you may give a Ranged unit +3 power.                                                                                    |                                                                                                                                         |
| 3    | Archer       | Ranged             | 1/1  | When attacking, at end of combat, deal damage equal to its power.                                                                | An unblocked Archer deals damage **twice** (normal + its ability). This is **intended** (decided). Hard-coded by name in the old engine |
| 4    | Pikeman      | Infantry           | 2/3  | +3 health when fighting cavalry.                                                                                                 |                                                                                                                                         |
| 4    | Hero         | Infantry           | 1/1  | On play: +1/+1 for each other unit you have in play.                                                                             |                                                                                                                                         |
| 4    | Captain      | —                  | 1/3  | Your infantry have +2/+2.                                                                                                        |                                                                                                                                         |
| 4    | Scorpion     | Ranged             | 2/1  | On play: you may choose another unit in play with health ≤ 2. Its owner discards it.                                             |                                                                                                                                         |
| 4    | Horse archer | Ranged, Cavalry    | 3/1  | Can only be blocked by Ranged units.                                                                                             | Hard-coded by name in targeting                                                                                                         |
| 5    | Knight       | Cavalry            | 4/3  | —                                                                                                                                | Vanilla                                                                                                                                 |
| 5    | Falcon       | Flying             | 3/2  | On play: look at the opponent's hand, then you may return this to your hand.                                                     |                                                                                                                                         |
| 5    | Crossbowman  | Ranged             | 3/2  | When this attacks, deal 2 damage to the opponent.                                                                                | Immediately on play                                                                                                                     |
| 5    | Catapult     | Siege              | 5/1  | Trample.                                                                                                                         |                                                                                                                                         |
| 6    | Paladin      | Cavalry            | 5/3  | On play: you may give a unit −2 health.                                                                                          | Can kill                                                                                                                                |
| 6    | Great eagle  | Flying             | 3/3  | On play: you may target a support in play. Its owner discards it.                                                                |                                                                                                                                         |
| 6    | Champion     | Infantry           | 4/5  | Taunt: the defender must block this before other units.                                                                          |                                                                                                                                         |
| 6    | Trebuchet    | Siege              | 7/1  | Can't block. Trample.                                                                                                            |                                                                                                                                         |
| 7    | Storyteller  | Infantry           | 1/1  | On play: you may put a Legendary unit from your discard pile into your hand. Has +2/+2 for each Legendary unit you have in play. |                                                                                                                                         |
| 7    | Tree of life | Legendary          | 1/12 | Can block any unit (including Flying). When this blocks a unit, gain life equal to the blocked unit's power.                     | Hard-coded by name in flying checks                                                                                                     |
| 7    | Pegasus      | Legendary, Cavalry | 4/4  | +1/+1 for each other cavalry you have in play.                                                                                   | ⚠ Only applied if the owner is active when combat resolves                                                                              |
| 7    | Dragon       | Legendary, Flying  | 6/3  | On play: draw a card.                                                                                                            |                                                                                                                                         |
| —    | Sauron       | Infantry           | 6/6  | Trample. If the Ring of power is attached at end of combat, you win.                                                             | Only from the Ring of power. **Tolkien IP: replace**                                                                                    |

## Supports

Kind: **I** = instant, **P** = permanent/global, **A** = attached (equipment).

| Cost | Name          | Kind | Text                                                                                                        | Notes                                                                                                                                                  |
| ---- | ------------- | ---- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2    | Rage          | A    | Attach to a unit: +3 power.                                                                                 |                                                                                                                                                        |
| 2    | Lifelink      | A    | Attach to a friendly non-siege unit. Just before combat resolves, gain life equal to its power.             | ⚠ "Friendly" and "non-siege" aren't enforced                                                                                                           |
| 2    | Blacksmith    | P    | Your units have +1 power.                                                                                   | Can start combat                                                                                                                                       |
| 2    | Rout          | I    | Choose a unit in play. Return it to its owner's hand. They can't play it again this combat.                 |                                                                                                                                                        |
| 3    | Inspiration   | A    | Attach to a unit: +3/+2.                                                                                    |                                                                                                                                                        |
| 3    | Wall          | P    | Attacking units have −2 power.                                                                              | Affects attacking units no matter who played it. Only useful for the defender, but it's permanent, so the attacker can technically open combat with it |
| 3    | Cancel        | I    | Target a support. Its owner discards it.                                                                    |                                                                                                                                                        |
| 4    | Vigilance     | A    | Attach to a friendly unit: +2/+2. After combat (after end-of-combat effects), return it to your hand.       |                                                                                                                                                        |
| 4    | Imitate       | I    | Choose a unit in play. This enters play as a copy of that unit.                                             | Was Copy (attacker only, friendly attackers). Now either player, any unit                                                                              |
| 4    | Volley        | P    | The opponent's units have −1 health.                                                                        | Kills every 1-health enemy unit on the spot, which is very strong                                                                                      |
| 5    | Snipe         | I    | Target a unit. Its owner discards it.                                                                       |                                                                                                                                                        |
| 5    | Leadership    | I    | Draw a card for each unit you have in play.                                                                 |                                                                                                                                                        |
| 5    | Wololo        | A    | Attach to an enemy unit. At end of combat, if it damaged you, put it in your discard pile, then exile this. | Steals cards. **AoE reference: rename**                                                                                                                |
| 5    | Wings         | A    | Attach to a unit: +3 power and Flying.                                                                      | ⚠ **Never grants Flying**, and its cleanup strips Flying from all copies of that unit (shared list)                                                    |
| 5    | Overwhelm     | P    | When you play a card costing ≤ 4 this combat, draw a card.                                                  |                                                                                                                                                        |
| 6    | Barrage       | I    | Up to two units costing ≤ 4: their owners discard them.                                                     | Interacts badly with Beethoven's cost mutation                                                                                                         |
| 6    | Castle        | P    | Prevent all damage from attacking non-siege units.                                                          | Implemented as −99 power                                                                                                                               |
| 6    | Flanking      | P    | At end of combat, deal 1 damage to the opponent per unit you have in play.                                  | ⚠ If the defender plays it, it damages the defender                                                                                                    |
| 7    | Ring of power | A    | Attach to a friendly unit: +3 power. At end of combat, if still attached, exile that unit and gain Sauron.  | 1 copy. **Tolkien IP: replace**                                                                                                                        |
| 7    | Valor         | P    | Your units have +3/+3.                                                                                      |                                                                                                                                                        |
| 7    | Engineering   | A    | Attach to a Siege unit: +10 power.                                                                          |                                                                                                                                                        |
| 7    | Wisdom        | P    | Choose two: draw two cards / gain 3 life / Legendary units have −4/−4 / your units have +2/+1.              | ⚠ The "Legendary −4/−4" option applies to **all** units                                                                                                |

## Actions

| Cost | Name              | Text                                                                                                         | Notes                                                              |
| ---- | ----------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| 2    | Trade             | Discard a card. If it was currency, draw two. Otherwise gain a Silver.                                       |                                                                    |
| 2    | Market            | Look at the top five cards of a shop pile. You may put any of them on the bottom. You may refresh your shop. | Any pile. The refresh is optional and normal (a pile ≤ your level) |
| 2    | Well              | Gain 2 life.                                                                                                 |                                                                    |
| 3    | Recall            | Put a card from your discard pile into your hand.                                                            |                                                                    |
| 3    | Sacrifice         | Deal 2 damage to the opponent. Lose 4 life.                                                                  |                                                                    |
| 3    | Merchant          | This turn, cards in your shop cost 1 less.                                                                   | Mutates cost, like Beethoven (less buggy)                          |
| 3    | Spy               | Look at the opponent's hand. You may choose a non-currency card. They discard it.                            |                                                                    |
| 4    | Reason            | Choose one: gain a Silver, or draw two.                                                                      |                                                                    |
| 4    | Breakthrough      | Choose a cost: your shop is that level this turn. Exile this.                                                |                                                                    |
| 4    | Raid              | Deal 2 damage. You may discard a cavalry card from hand to draw two.                                         |                                                                    |
| 4    | Reform            | Exile a card from your hand. Draw three.                                                                     |                                                                    |
| 5    | Upgrade           | Exile a non-currency card from hand. Gain a card from your shop.                                             | Two-step choice                                                    |
| 5    | Chapel            | Exile at least two cards from hand. Gain a Gold.                                                             |                                                                    |
| 5    | University        | Gain 2 life. Draw two.                                                                                       |                                                                    |
| 6    | Redeploy          | Put up to two non-Legendary units from your discard pile into your hand.                                     |                                                                    |
| 6    | Library           | Look at the top card of your deck, you may discard it, then draw three.                                      |                                                                    |
| 6    | Alchemy           | Exile a card from hand. Then gain 1 life per card in hand.                                                   |                                                                    |
| 7    | Artillery         | Deal 5 damage to the opponent.                                                                               |                                                                    |
| 7    | Fires of industry | Draw until you have 7 cards in hand, discarding any currency drawn.                                          |                                                                    |
| 7    | Free trade        | This turn you can buy from shop discard piles at or below your shop level.                                   |                                                                    |

## Mechanical themes in the current pool

These are useful when redesigning:

- **Economy:** Cobalt (catch-up), Black market, Diamond, Adam Smith, Victoria, Merchant,
  Beethoven, Breakthrough, Free trade.
- **Card flow:** Reason, Reform, University, Library, Fires of industry, Leadership, Overwhelm,
  Elizabeth, Socrates, Moses, Dragon.
- **Deck thinning (exile):** Reform, Chapel, Upgrade, Alchemy.
- **Hand disruption / information:** Thief, Spy, Scout, Falcon.
- **Direct damage:** Sacrifice, Raid, Artillery, Crossbowman, Archer, Flanking.
- **Life gain:** Well, Cleopatra, Thomas Aquinas, Gandhi, Lifelink, Tree of life, University,
  Alchemy, Wisdom.
- **Tribal:** cavalry (Genghis, Pegasus, Raid, Pikeman as a counter), infantry (Captain), ranged
  (Arrow runner, Horse archer), siege (Engineering, Castle as a counter), legendary (Storyteller,
  Wisdom as a counter).
- **Removal:** Rout, Snipe, Barrage, Scorpion, Paladin, Volley, and Cancel / Great eagle for
  supports.
- **Alternate win conditions:** Eva, Ring of power → Sauron.
