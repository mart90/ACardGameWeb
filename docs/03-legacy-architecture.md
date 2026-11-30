# Legacy code base (`../ACardGame`)

This summarizes the C#/MonoGame implementation (v0.4, last commit early 2025, 58 commits). Its
purpose is to show what to keep (the rules knowledge) and what not to repeat (the structural
problems).

## Solution layout

| Project            | What it is                                                                    | Size                                            |
| ------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------- |
| `ACardGameLibrary` | Shared game engine, card definitions, bot, network DTOs                       | ~5.8k lines (3.9k of which is `CardLibrary.cs`) |
| `ACardGame`        | MonoGame desktop client: custom UI framework, game windows, networking client | ~4.6k lines                                     |
| `ACardGameServer`  | LiteNetLib UDP server, EF Core + MySQL (users, games, moves, Elo rating)      | ~0.5k lines                                     |

Assets: placeholder card frames (a coloured border on white, with the type name at the bottom), a
grey wallpaper of outlined boxes, a few sounds (combat, draw, error, game start, play card), and
SpriteFonts. There's no card art. The `.pdn` files are an older card set.

## Engine (`ACardGameLibrary`)

### Model

- `Card` is the base class, with subclasses `CurrencyCard`, `CreatureCard`, `SupportCard`, and
  `Equipment : SupportCard`. A card mixes **definition data** (name, cost, text, types, effects) and
  **instance state** (owner, `IsTargeted`, `IsTargeting`, `IsBeingPlayed`, counters, temporary
  stat changes) in one mutable object.
- `CardLibrary.Cards` is a static list of prototypes. `GetCard(name)` clones a prototype with
  `MemberwiseClone` (a **shallow** clone: `Types` and `ValidTargetTypes` lists are shared between
  all copies) and hands out a global incrementing `Id`.
- `Player` holds lists for Deck, Hand, DiscardPile, Shop, CardsPlayedThisTurn and
  ActiveCombatCards, plus Leader, Life, MoneyToSpend, ShopLevel, ShopRefreshCost, FreeShopRefreshes
  and flags.
- `GameStateManager` is one big mutable object holding the whole game: both players, the shop pool
  and shop discard (single lists filtered by cost), combat state, event listeners, combat
  modifiers, the public log, **and a set of UI signalling flags** (`ActivateSelectorFlag`,
  `RequireAccept`, `OptionsPickerOptions`, `MessageToPlayer`, `ActivateShopCostPickerFlag`,
  `RevealOpponentHand`, `EinsteinResolvedFlag`, `CharlemagneCounter`, …).

### Effects

Each card has a list of `CardEffect {Phase, ResolveOrder, Action<GameStateManager, Player>}`. The
phases are:

- `OnPlay` and `OnBuy`.
- `OnMoveToDiscard` and `OnRemove` (removal from the battlefield).
- `OnAccepted`: runs after the player confirms targets, for cards that target _before_ being
  played.
- `OnAcceptedAfterPlay`: a chain of steps indexed by `ResolveOrder`, for cards that prompt the
  player _after_ they're played.

Ongoing effects use two mechanisms:

- **`GameEventListener`** objects are registered by name in a global list and triggered on
  `GameEvent`s (StartingTurn, Buying, PlayingAction, StartingCombat, EndingCombat, DealingDamage,
  …). They're removed by **name string** (`RemoveFirstListener("Wololo", owner)`). Listeners run in
  reverse order of registration, which gives LIFO.
- **`CombatModifier`** objects are power/defense deltas with predicates on the creature (and
  optionally on the opposing creature). Power and defense are computed on demand. The modifiers
  are cleared at the end of combat.

Some rules are **hard-coded by card name** in the engine: Assassin's exile, Archer's damage, Horse
archer's blocking restriction, Tree of life's flying exception, Champion versus Charlemagne. Others
are implemented by **mutating shared values**, such as `card.Cost` for Merchant and Beethoven, or
`Types.Remove(Flying)` for Wings.

### Player input flow

Input was split between the UI (`GameWindow.cs`) and the engine:

1. Click a card in hand. If `CardTargetsOnPlay`, it's marked `IsTargeting` and `RequireAccept` is
   set. Otherwise `PlayCard` runs immediately.
2. Clicking cards anywhere toggles `IsTargeted`. The UI validates the targets with
   `IsValidTarget`, `MinTargets` and `MaxTargets` when you press **Accept**.
3. Effects that need input mid-resolution set flags that the UI polls each frame in `Update()`
   (open the selector, show the option picker, show the cost picker). The player then presses
   Accept again, and the UI calls the next `OnAcceptedAfterPlay` step.
4. In combat, each play switches `ActivePlayer`, so "active player" means "who has priority", not
   "whose turn it is". As a result, `OwnersTurnOnly` listeners behave unpredictably in combat
   (see the Joan of Arc and Pegasus bugs).

### Bot

`Bot.cs` is a "2-cost aggro bot". It only buys a fixed list of 2-cost cards, refreshes when the
shop has nothing it wants, attacks with creatures in a priority order, and always passes when
defending. It reaches into engine internals directly, for example by setting `IsTargeting` and
`IsTargeted` itself.

## Multiplayer

The legacy multiplayer used **deterministic lockstep**:

- The server creates a game with a `ShuffleSeed` and sends it to both clients. Both run the full
  engine locally with the same seeded `Random`.
- Each player's actions are sent as `GameMove` records (move type, card id, accept parameters with
  the targeted card ids and chosen options). The opponent's client replays them.
- Card ids must match on both clients. This depends on identical creation order through the global
  `NextCardId`.
- The server stores moves and results and updates Elo. It doesn't validate moves.

Consequences:

- **Hidden information isn't hidden.** Each client has the opponent's full hand and deck order in
  memory.
- **There's no server-side validation**, so the server can't detect cheating.
- **Any non-determinism desyncs the game.** For example, `Extensions.ShuffleSeed` is a static
  value shared by everything, and Thief uses a random discard.
- The connection key and database connection settings live in source and config files.

## Lessons for the rewrite

1. **Separate definition from instance from presentation.** Card definitions should be immutable
   data, card instances small state records, and names, text and art a swappable theme layer. The
   retheme then won't touch rules code.
2. **Never mutate shared definition data.** Compute costs, types and stats from base values plus
   active modifiers.
3. **Make "whose turn" and "who has priority" separate concepts.**
4. **Represent pending player decisions explicitly**, as a `PendingDecision` in the game state,
   instead of UI flags. The engine should never know a UI exists.
5. **Model keywords as data, not name checks.** Use flags like `cannotBlock`, `taunt`, `trample`,
   `flying`, `blockableOnlyBy`, `canBlockFlying`, and so on.
6. **Make the engine pure and serializable**, with a seeded RNG stored in state. That makes
   replays, an undo stack for testing, and server authority easy.
7. **Use a server-authoritative model for online play**, with per-player redacted views.
8. **Check for a win after any life change**, not just in a couple of places.
9. **Give targeting validity a single source of truth** that the UI, bot and server all use.
