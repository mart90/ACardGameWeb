# Rules (as designed and as implemented)

This is a cleaned-up version of the rulebook, cross-checked against the legacy engine
(`../ACardGame/ACardGameLibrary/GameStateManager.cs`). Where the rulebook and the code differ, or
the rulebook says nothing, it's marked **[code]**, **[gap]** or **[diff]**. Bugs and open design
questions are collected in [04-issues-and-design-notes.md](04-issues-and-design-notes.md).

The game doesn't have a final name yet. These docs call it "the game".

## Overview

A 2-player, combat-focused deckbuilder that mixes Magic: The Gathering (creatures, blocking, combat
tricks) with Dominion (buying cards into your deck from a market). You reduce your opponent's life
to 0, mostly by attacking once per turn.

Three things set it apart from both of its inspirations:

1. **Your hand persists between turns.** At the end of your turn you discard only the cards you
   _played_, then draw 3. Unplayed cards stay in your hand. A soft hand limit (Fatigue) keeps hands
   in check.
2. **Each player has their own 3-card shop**, drawn from shared tiered piles (cost 2–7). You choose
   which tier to refresh from, up to your _shop level_, and you can pay to raise the level.
3. **Combat is a back-and-forth exchange.** The defender plays blockers and tricks _from their
   hand on your turn_, so cards you keep in hand double as defense.

## Components

- **Basic supply** (always available, unlimited): Silver (cost 3, worth 1) and Gold (cost 6, worth 2).
- **Shop pool:** every other card with a cost, split into six face-down piles by cost (2–7) and
  shuffled. Each pile has its own face-up **shop discard** pile.
- 89 distinct cards in the pool (158 copies). See [02-card-catalog.md](02-card-catalog.md).

## Setup

1. Shuffle each shop pile.
2. Each player draws a 3-card starting shop from the 2-cost pile.
3. Each player starts with **4 Silver in hand**. Their deck and discard pile are empty.
4. **[gap → code]** Starting life is **20**.
5. Choose the starting player at random.

## Zones (per player)

| Zone                        | Visibility               | Notes                                                             |
| --------------------------- | ------------------------ | ----------------------------------------------------------------- |
| Hand                        | Owner only               | Kept between turns                                                |
| Deck                        | Hidden (count is public) | Drawn from the top                                                |
| Discard pile                | Public                   | Shuffled into a new deck when you need to draw from an empty deck |
| Played this turn            | Public                   | Separate from discard. Moves to discard at end of turn            |
| Leader                      | Public                   | 0 or 1 card                                                       |
| Shop                        | Public                   | Up to 3 cards. A bought slot stays empty until the next refresh   |
| Battlefield (during combat) | Public                   | Attacking units, blockers, attached supports, global supports     |

Shared zones: the shop piles (hidden, count public) and the shop discards (public). Exiled cards
leave the game.

## Turn structure

The turn has no fixed phases. On your turn you can do any of the following, as often as you like
and in any order:

1. **Play a card** (see _Playing cards_).
2. **Refresh your shop.** The first refresh each turn is free. After that, each refresh costs
   **1 currency or 3 life**.
   - The old shop cards go to the shop discard pile that matches their cost.
   - You draw 3 new cards from a pile whose cost is at or below your shop level.
   - If that pile is empty, shuffle its discard pile to form a new one.
   - **Decided:** you choose the pile at refresh time. The client remembers a preferred pile.
     When you upgrade, the preference moves up with your level if it was set to the highest
     available pile.
   - **Decided:** if you can afford both 1 currency and 3 life, you choose how to pay. Otherwise
     the payment you can afford is used.
   - **[code]** There's no free refresh on each player's first turn, because the free refresh is
     granted when a turn _ends_.
3. **Upgrade your shop** for (3 + current level) currency: 2→3 costs 5, then 6, 7, 8, 9. The
   maximum level is 7.
4. **Buy a card from your shop** by paying its cost. It goes to your discard pile.
5. **Buy a Silver (3) or a Gold (6).** It goes to your discard pile.
6. **Attack** by playing a unit or support (see _Combat_). Once per turn.
7. **End your turn:**
   1. Move all "played this turn" cards to your discard pile.
   2. **Fatigue:** if you have more than 12 cards in hand, lose life equal to (hand size − 12).
   3. Draw 3 cards. The starting player draws only **2** at the end of the very first turn.
   4. Unspent currency is lost.

**Currency** is a pool that resets every turn. Playing a currency card adds its value to the pool,
and you spend from the pool for buying, upgrading and paid refreshes.

**Drawing:** if your deck is empty, shuffle your discard pile to form a new deck. If both are
empty, you draw nothing.

**Winning:** a player at 0 life or less loses. There are also alternate win conditions on cards:
The Ancient (worship 10 times), and The Messiah with The Message attached just after combat resolves.

## Playing cards

There are five card types: **Currency, Action, Leader, Unit, Support.**

| Type     | Outside combat                                                                  | During combat | Where it goes    |
| -------- | ------------------------------------------------------------------------------- | ------------- | ---------------- |
| Currency | Yes. Adds its value to the pool                                                 | No            | Played this turn |
| Action   | Yes. Resolve the effect                                                         | No            | Played this turn |
| Leader   | Yes. Replaces your current leader, which is removed from the game               | No            | Leader slot      |
| Unit     | Yes. **Starts combat** as the attacker (once per turn)                          | Yes           | Battlefield      |
| Support  | Only _permanent_ supports can start combat. Instant and attached supports can't | Yes           | Depends on kind  |

Supports come in three kinds:

- **Instant** (e.g. Rout, Snipe, Strategy): resolves, then is set aside (out of play) until
  cleanup. Then the attacker's copy goes to "played this turn" and the defender's to their discard
  pile. Being set aside, it can't be reshuffled into a deck and played again in the same combat.
- **Permanent / global** (e.g. Wall, Blacksmith, Valor): stays on the battlefield until combat
  ends.
- **Attached** (the code calls these _Equipment_, e.g. Rage, Wings): attaches to a target unit
  and leaves with it.

Subtypes: Infantry, Cavalry, Ranged, Flying, Siege, Legendary. They matter for keywords and card
interactions.

## Combat

1. **Start:** the active player plays a unit, or a permanent support, outside combat. They
   become the **attacker** and their opponent the **defender**. A player can start combat only
   once per turn.
2. **Exchange:** after each card is played, priority passes to the other player. On your priority
   you play a unit or support, or **pass**. When both players pass in a row, combat resolves.
   - An attacker's unit is an **attacking unit**.
   - A defender's unit must **block** a specific attacking unit. Several blockers can
     block the same attacker.
   - Currency, Action and Leader cards can't be played during combat.
3. **Removal:** a unit whose health drops to 0 at any point is removed immediately, together
   with its attached supports. The code checks this after every play.
4. **Resolution:** for each attacking unit, with the blockers' power and health summed
   (a unit's power is all its modifiers added up, and never less than 0):
   - It is **blocked** if `attacker power < total blocker health` **or**
     `attacker health ≤ total blocker power`.
   - If it isn't blocked, it deals damage equal to its power to the defender.
   - **Overwhelming:** if it is blocked, it still deals `power − total blocker health` (when that's
     positive).
   - **Units don't damage each other.** Blocking decides only whether damage gets through, so
     blockers and attackers survive resolution.
5. **Cleanup:** the attacker's battlefield cards go to "played this turn". The defender's go to
   their discard pile, so the defender's blockers are spent too. All combat modifiers end.
6. The attacker's turn continues after combat. They can still play currency and actions and buy
   cards, but they can't attack again.

### Keywords and combat rules

| Keyword                      | Rule                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Flying**                   | Can only be blocked by Flying or Ranged units (and Tree of life). **[code]** Ineligible blockers can still be assigned and are silently ignored at resolution |
| **Overwhelming**             | See resolution above                                                                                                                                          |
| **Can't block**              | Assassin, Trebuchet. The code enforces this as "can only be played as the attacker"                                                                           |
| **Taunt** (Champion)         | The defender can't assign a blocker to units without taunt until all units with taunt are blocked                                                             |
| **Devotion**                 | When combat resolves, this unit's owner gains life equal to its power. Gained before any combat damage                                                        |
| **Unblockable**              | Charlemagne's second unit                                                                                                                                     |
| **Only blockable by Ranged** | Horse archer                                                                                                                                                  |
| **Exile**                    | The card is removed from the game                                                                                                                             |

### Resolution order

When several effects trigger at the same time, the one that came into play **last** resolves first
(LIFO). The code does this by iterating its event listeners in reverse.

## Misc

- **"Choose" means a card in play** (decided 2026-12-09): when a card tells you to choose a card,
  you can only choose a card in play unless it says otherwise ("from your discard pile"). In play
  means units and non-instant supports on the battlefield, and active leaders. So card texts no
  longer say "in play" after "choose".
- **"Deal damage" means to your opponent** (rules reference 1d): when a player or their units deal
  damage, their opponent's life is reduced, so card texts no longer say "to your opponent". Attila
  the Hun keeps it, since there it decides whose damage is increased.
- Hidden information: hands, decks and shop-pile order. Effects such as Scout, Spy and Plunder
  reveal an opponent's hand.
- The legacy client had hot-seat, a vs-bot mode (a simple 2-cost aggro bot that never blocks) and
  online multiplayer with Elo rating.
