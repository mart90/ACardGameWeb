# Implementation plan

Goal: a web version of the game with a rules engine built for change (gameplay tweaks, a full
retheme, art later), a UI designed from scratch, and a path to online play.

## 1. Tech stack (recommended)

| Concern                | Choice                                                                                                       | Why                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Language               | **TypeScript** everywhere                                                                                    | One engine runs in the browser (hot-seat) and on the server (online)                                                         |
| Repo                   | **npm workspaces** monorepo                                                                                  | Engine, content, web app and server as separate packages. (pnpm is broken on the dev machine, and npm workspaces are enough) |
| Engine                 | Plain TS, no dependencies, pure functions over JSON-serializable state                                       | Testable, replayable, works on a server                                                                                      |
| Tests                  | **Vitest**                                                                                                   | Fast, TS-native                                                                                                              |
| Web app                | **React + Vite**                                                                                             | Mature ecosystem, quick iteration                                                                                            |
| Animation              | **Motion** (`motion/react`) with shared-layout animations                                                    | Cards flying between zones (hand → board → discard) is the core feel of a digital card game                                  |
| Client state           | **Zustand**                                                                                                  | Small store that wraps engine state and the UI-only state (hover, drag, selection)                                           |
| Styling                | CSS Modules + CSS custom properties (design tokens)                                                          | Lets the theme be swapped by changing tokens                                                                                 |
| Rendering              | DOM/CSS, not canvas                                                                                          | Text-heavy cards, accessibility, devtools. Fewer than 60 cards on screen. Add a Pixi layer only for VFX if ever needed       |
| Online (first release) | Node + WebSockets (plain `ws`, or Colyseus / Cloudflare Durable Objects; decide in phase 6)                  | Server-authoritative using the same engine package                                                                           |
| Hosting                | Static hosting for the client (Cloudflare Pages, Netlify, Vercel) plus a small Node host for the game server | Hot-seat testing needs no server                                                                                             |

Alternative considered: Blazor WASM, to reuse C#. Rejected because the engine needs a structural
rewrite anyway (see [03-legacy-architecture.md](03-legacy-architecture.md)), and the web UI and
animation ecosystem is much stronger in TS/React.

## 2. Repository layout

```
ACardGameWeb/
  docs/                    ← these documents
  packages/
    engine/                ← rules: state, actions, combat, effects, RNG, legal moves, views
      src/core/            ← state types, reducer, turn and shop logic, combat, modifiers
      src/cards/           ← card definitions (mechanics only), one file per tier
      test/
    content/               ← presentation: names, rules text, flavor, keyword glossary, art refs
  apps/
    web/                   ← React client
    server/                ← (phase 6) online play
```

A bot is out of scope for now. The engine's `getLegalActions` would make adding one later
straightforward.

## 3. Engine design

### 3.1 State

- `GameState` is a plain object: players, zones, shop piles and discards per tier, combat
  sub-state, pending decision, RNG state, turn counter, log, winner.
- `CardInstance` is `{ iid, defId, owner, ...per-instance state (counters, attachedTo, temp mods) }`.
  Zones hold arrays of `iid`s, and an `instances` map is the single source of truth.
- `CardDef` holds mechanics only: `{ id, cost, type, subtypes, power?, defense?, value?, copies,
keywords, abilities }`.
- The `id` is a stable slug (e.g. `swordsman`). The display name lives in `content`, so a
  retheme renames things without touching the engine.

### 3.2 Actions, decisions and events

- Player intents are `Action`s: `PlayCard`, `Buy`, `BuyBasic`, `RefreshShop{tier, payWith}`,
  `UpgradeShop`, `Pass`, `EndTurn`, `Worship`, `Decide{decisionId, choice}`, `Concede`.
- `applyAction(state, action) → { state, events }` is pure. Invalid actions are rejected with a
  reason.
- `getLegalActions(state, player)` drives UI highlighting, server validation and fuzz tests: one
  source of truth.
- `RefreshShop{tier, payWith}` carries the chosen tier and payment. The "preferred refresh tier"
  that follows upgrades (see [04](04-issues-and-design-notes.md) B2) is client state.
- **Pending decisions.** When an effect needs input (choose targets, choose options, pick a tier,
  choose from revealed cards, yes/no), the engine stores
  `pendingDecision { id, player, kind, constraints, sourceCard }` and stops. The next `Decide`
  action resumes resolution.
- **Resolution queue.** Effects resolve from a serializable stack of steps. A step that needs input
  produces a decision, and the continuation is referenced by key rather than held in a closure.
  State stays serializable for save, replay and the server.
- **Turn vs priority.** The state has `turnPlayer` and a separate `priorityPlayer`.
- **Events.** `events` is a typed list (`CardDrawn`, `CardMoved`, `DamageDealt`, `LifeGained`,
  `CombatStarted`, `BlockDeclared`, `CombatResolved{perLane}`, `ShopRefreshed`, …). The UI
  animates them in order, and the log renders them through `content` for wording.
- **Hidden information.** `viewFor(state, player)` redacts the opponent's hand, deck order and pile
  order. The UI only ever receives views, even locally, so online play needs no UI changes.
- **RNG.** A seeded PRNG (e.g. sfc32) lives in the state. No `Math.random` in the engine.

### 3.3 Abilities and modifiers

- **Keywords are data:** `flying`, `trample`, `taunt`, `cannotBlock`, `canBlockFlying`,
  `blockableOnlyBy: ['ranged']`, `exileIfBlocked`, `unblockable`. Combat code reads keywords and
  never checks card names.
- **Static/continuous effects** (Blacksmith, Valor, Wall, Captain, Genghis, cost reductions) are
  `Modifier`s attached to a source instance. They're **computed on read** (`getPower`,
  `getDefense`, `getCost`, `getSubtypes`) and disappear automatically when the source leaves play.
  Nothing mutates definitions.
- **Triggered abilities** are `on(event, condition, effect)`, registered while the source is in
  its active zone (leader slot, battlefield). They're removed automatically with the source. LIFO
  ordering is preserved.
- **Win check** runs after every state change that touches life.

### 3.4 Testing strategy

- Unit tests for each rules section: draw/reshuffle, shop refresh and upgrade, fatigue, first-turn
  draw, combat resolution truth table, keywords.
- **At least one test per card**, written as given / when / then using a small scenario builder.
- **Fuzz test:** thousands of games with random legal actions, asserting invariants:
  - card count is conserved (aside from exile and gain);
  - no exceptions;
  - `getLegalActions` is never empty for a player who has to act;
  - the game always terminates under a turn cap.

  This catches whole classes of bugs like A7 and A8.

- **Replay test:** applying a recorded action log from the seed reproduces the same state.

### 3.5 Clock readiness

The clock itself lives on the server (phase 6), because the engine never reads wall-clock time.
To make the clock easy to add, the engine guarantees two things from phase 1:

- **`awaitingPlayer(state)`** always says exactly whose input the game is waiting for. That's the
  turn player in the main phase, the priority holder in combat, or the player who owes a pending
  decision. Whoever it names is the player whose clock runs.
- **Time running out is just an action.** The server submits `Timeout{player}`. It goes through
  the same reducer and is recorded in the replay log. It doesn't lose the game: the game acts for
  the player instead (decided 2026-12-10, see the clock notes under phase 6).

## 4. UI design

The new UI shares nothing with the legacy one. Reference games, and what to take from each:

| Reference                       | Take                                                                                                                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Legends of Runeterra**        | Combat **lanes**: attackers line up in the centre and the defender drags a blocker in front of an attacker. This matches our blocking model almost exactly. Also the clear pass/priority indicator and keyword tooltips |
| **Hearthstone**                 | Board feel: opponent at top, you at bottom, fanned hand, hero portrait with life, a big contextual "End turn" button, the targeting arrow, and juicy card movement                                                      |
| **MTG Arena**                   | Explicit priority passing, the stack, clear "waiting for opponent" states, and the hover-to-enlarge inspector                                                                                                           |
| **Slay the Spire**              | Deckbuilder readability: draw and discard pile counters you can click to view, and a clean card frame hierarchy                                                                                                         |
| **Dominion Online / Ascension** | Market presentation: a supply row, buy affordance, and the cost visible at a glance                                                                                                                                     |
| **Marvel Snap**                 | Large, readable cards with minimal chrome, and strong feedback on numbers changing                                                                                                                                      |

### 4.1 Layout (desktop first; phone required before the first release)

Desktop landscape is built first, but with phone in mind from the start:

- Components size themselves from their container (CSS container queries), not the viewport.
- Every interaction has a tap path, not only drag or hover. Hover-only affordances get a
  long-press equivalent.
- Board regions are separate components, so a phone layout can rearrange them (for example, the
  market becomes a bottom sheet and the opponent bar shrinks) without rewriting them.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [Opp leader] Opp name   ♥ 17    hand ▮▮▮▮ 5   deck 8  discard 6   Shop Lv 3 │
│              Opp shop (3 mini cards, public)                [log ▸]         │
├───────────────────────────────────────────────────────────────────────────┤
│                                                     │                      │
│        BATTLEFIELD / LANES (combat)                 │   MARKET  (Lv 3 ▾)   │
│   ┌──────┐   ┌──────┐   ┌──────┐                    │   [card][card][card] │
│   │block │   │      │   │block │  ← defender side   │   Silver 3  Gold 6   │
│   │ers   │   │      │   │      │                    │   ⟳ Refresh (free)   │
│   ├──────┤   ├──────┤   ├──────┤                    │   ⬆ Upgrade (6)      │
│   │ATK   │   │ATK   │   │ATK   │  ← attacker side   │                      │
│   └──────┘   └──────┘   └──────┘                    │  (collapses during   │
│   "Blocked"  "4 through" "Trample 2"                │   combat)            │
│   Global supports: [Wall] [Valor]                   │                      │
│  (out of combat: leaders + "played this turn" tray) │                      │
├───────────────────────────────────────────────────────────────────────────┤
│ [Deck 7]  ┌───fanned hand (playable cards glow)───┐  ◉ 4 coins  [END TURN] │
│ [Disc 5]  └────────────────────────────────────────┘  [My leader] ♥ 20     │
└───────────────────────────────────────────────────────────────────────────┘
```

- **Prompt banner** at the top of the centre area: "Choose a creature to block", "Opponent is
  responding…", "Both passed: resolving".
- **Inspector:** hovering or long-pressing a card shows an enlarged version with keyword
  tooltips.
- **Contextual main button:** End turn / Pass / Confirm / Waiting, with a colour state that shows
  who holds priority.
- **Modals** for decisions that need them: options (Wisdom, Reason), choosing from revealed cards
  (Spy, Library, Market), and the tier picker. Targeting uses an **arrow** onto board cards, not a
  modal.

### 4.2 Interaction

- Drag a card from hand to play it, or click it to play (with a confirm step for targeting
  cards). Every action has a keyboard path.
- During combat, a defender's creature is dragged onto an attacker lane. Valid lanes highlight
  and invalid ones show why ("Flying: needs Ranged or Flying").
- **A live outcome preview on every lane** while you hover a potential blocker or trick: this is
  the key readability feature.
- Clicking a deck or discard pile opens a pile viewer. Shop tiers show remaining counts and their
  discard piles.
- Undo isn't planned (hidden information), but there's a "confirm end turn while you still have
  playable cards" safeguard.

### 4.3 Card frame (theme-neutral until the retheme)

The frame anatomy:

- cost (top-left);
- name;
- art window (generated placeholder: type icon over a gradient, until real art arrives);
- type line with subtypes;
- rules text with **bold keywords**;
- stats: P/D for creatures, value for currency;
- a frame colour per type.

Three sizes: hand, board (compact: art + stats) and inspector (full). All colours, fonts and radii
are CSS tokens, so the retheme is a token swap plus content.

### 4.4 Visual direction

A neutral dark-table theme for now, picked to be easy to restyle. The real art direction waits for
the retheme. The first UI deliverable is a **card gallery page** that renders every card in all
three sizes. It doubles as the design sandbox and as a tool for the retheme.

## 5. Phases

Each phase ends with something runnable. Rough sizes assume focused sessions.

| Phase                       | Deliverable                                                                                                                                                                                                                         | Done when                                                                          |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **0. Setup** ✅             | `git init`; npm-workspaces monorepo; TypeScript, ESLint, Prettier, Vitest; Vite + React app shell                                                                                                                                   | `npm test`, `npm run typecheck` and `npm run dev` work                             |
| **1. Engine core** ✅       | State, RNG, zones, setup, turn flow, currency, buying, basic supply, shop refresh (tier and payment choice) and upgrade, fatigue, win checks, `getLegalActions`, `viewFor`, events                                                  | Unit tests and fuzz test pass with vanilla cards only                              |
| **2. Combat** ✅            | Start combat, priority exchange, blocking, keywords, attached supports (stats and attach rules as data), removal at 0 defense, resolution and cleanup. Ability-based combat modifiers (Blacksmith, Wall, Valor, …) moved to phase 3 | Combat truth-table tests pass                                                      |
| **3. Card port** ✅         | Ability framework (modifiers, triggers, decisions), then all 89 pool cards, with the legacy bugs fixed rather than ported (A1–A18)                                                                                                  | One test per card; fuzz test green, including a variant that plays every card      |
| **4. UI foundation** ✅     | Design tokens, card component (3 sizes), card gallery page, inspector, keyword glossary                                                                                                                                             | Gallery shows every card legibly                                                   |
| **5. Playable hot-seat** ✅ | Board layout, hand, market, combat lanes with outcome preview, decisions UI, animation pipeline driven by events, log, pass-device screen (can be turned off), win screen, sounds                                                   | A full hot-seat game is playable in the browser. **This is the gameplay test bed** |
| **6. Online**               | Server-authoritative rooms, invite link, reconnect, redacted views, **accounts, rating and game clock**                                                                                                                             | Two browsers can play a full rated, timed game                                     |
| **7. Phone layout**         | Responsive and touch layout for phones                                                                                                                                                                                              | A full online game is playable on a phone                                          |
| **8. Retheme + art**        | New names, text and flavor in `content`, frame styling, art sourced or generated                                                                                                                                                    | Deferred, as you asked                                                             |

**First release = phases 0–7**, plus whatever retheme and art is ready by then.

Gameplay redesign can happen **at any point after phase 3**. Because mechanics live in data and
tests describe behaviour, changing a card is a small, local edit, and hot-seat (phase 5) is where
it gets tested.

### Notes from phase 5, for phase 6

- **The UI talks to a `GameClient` interface** (`apps/web/src/game/client.ts`): `snapshot(viewer)`
  returns a view plus that player's legal actions, and `dispatch`, `explain` and `preview` act on
  it. `HotSeatClient` implements it locally. The online client implements the same interface over
  a socket. `dispatch` will need to become async.
- **Views carry derived numbers** (`GameView.derived`): live creature stats, lane outcomes, current
  costs, effective shop levels, upgrade costs and refresh payments. The UI never runs engine
  queries on hidden state, so a server can send exactly the same view.
- **Lane previews** (the "→ Blocked" shown while hovering a target) currently simulate the action
  on the full state. Online, the server will have to answer preview requests, or the client
  shows previews only for blocks, which it can compute from public information.
- **Log lines are rendered per player** at dispatch time, using `eventsFor`, so redacted
  information never reaches the other player's log.

### Phase 6 plan: online play, and an AI opponent for an experiment

The user wants to play against an AI agent: a separate Claude Code instance, in its own folder,
that keeps a library of strategy notes (`.md` files) and loads them at the start of each game. The
agent is just another online player, so phase 6 builds online play first and the agent seat on
top of it.

**Order of work**

1. ✅ **Server core** (`apps/server`, Node + `ws`). Rooms with two seats, each joined with a
   secret seat token. The full `GameState` lives only on the server. Games are saved as seed plus
   action log (enough to replay them). Runs on the user's machine for the experiment; hosting is
   decided later.
2. ✅ **Leak audit.** Every message to a seat is built from `viewFor`, `eventsFor`, that seat's legal
   actions and errors for its own actions. A fuzz test records everything sent to each seat over
   thousands of random games and fails if any of it identifies a card hidden from that seat
   (opponent's hand, decks, shop piles, RNG state). Instance ids must not identify cards.
3. ✅ **Online web client.** A `GameClient` over WebSocket (async `dispatch`), invite link,
   reconnect. Server-side previews only where public information suffices (lane outcomes for
   blocks), since today's `preview` simulates on the full state.
4. ✅ **Agent API.** HTTP/JSON endpoints for a seat, wrapped in a small MCP server the agent's
   folder registers: `join_game`, `wait_for_turn` (long poll), `get_state`, `act`, `card` /
   `rules`, `game_record`. The agent reads a **text summary** instead of the raw view: the same
   information as the human's screen (including what can be opened: discard piles, played cards,
   the log), card names and rules text from `@acg/content`, plus conveniences computed from
   public information (lane outcomes, what's affordable). Legal actions are a numbered list; the
   agent answers with a number, checked against a state version. Multi-card choices (Chapel)
   take a list of candidate numbers.
5. ✅ **Agent folder template** (outside this repo): a `CLAUDE.md` (read `notes/*.md` at game start,
   play through the tools, update the notes after the game) and permission settings that deny
   reading this repo and the server's data, so the game tools are its only view of the game.
6. ✅ **Lobby and clock.** Anonymous players: one creates a lobby (name, timer on or off) and
   sends the invite link; the other opens it and picks a name. The game starts when both are in.
7. **Accounts and rating** for human games.

**Notes from step 6 (lobby and clock)**

- Lobby rooms are created with `lobby: true`. Their record has `joined: [bool, bool]`; nobody can
  act (and legal actions are empty) until both seats have joined. A player's name can be set when
  joining, until the game starts. The opening log is only rendered once the game starts, so it
  carries both names. Rooms without a lobby (agent games) start right away, untimed.
- The clock (`apps/server/src/clock.ts`) is a chess clock: 5 minutes each, and a minute added to
  a player's bank when their turn ends. However little is left, a bank is topped up to 30 seconds
  when its player's turn starts, and to 10 seconds whenever they must decide in combat or on the
  opponent's turn (each time they get priority, or owe a decision). It runs for `awaitingPlayer(state)`: the turn player
  in the main phase, the priority holder in combat, or whoever owes a pending decision. It starts
  when both players are in, keeps running while a player is disconnected, and stops when the
  game ends.
- Time running out submits `timeout`, which acts for the player: a pending decision gets its
  first valid answer (the fewest picks allowed, so optional choices are declined), in combat they
  pass, otherwise their turn ends. The log says "X ran out of time." Thanks to the minimums, a
  player who has run out still gets 10 seconds for each later combat decision and 30 seconds for
  their next turn.
- Clients get a `room` message (names, who has joined, settings, clock) on joining and after every
  change, and count the running clock down locally from when it arrived.
- Each bank is saved in the record after every action. After a server restart the clock goes on
  from there; the time the server was down isn't charged.

**Notes from steps 1–3**

- The server's per-connection logic (`apps/server/src/session.ts`) doesn't know about sockets,
  so the web tests run real rooms and sessions in memory behind a fake socket.
- The leak test (`packages/engine/test/leak.test.ts`) found no leaks. Error messages were a
  separate channel: an action naming a card the seat can't see gets "No such card", the same as
  a card that doesn't exist, so errors can't be used to probe hidden cards.
- Lane previews online return lane outcomes only (`preview` → `previewed`), never a full view.
- Online, the store keeps the same log, floating numbers, sounds and combat report as hot-seat,
  built from the server's redacted events and log lines for the seat.
- Seat tokens are the only authentication until accounts exist. The server listens on
  127.0.0.1 only.

**Notes from step 4**

- The game server renders the agent's text (`apps/server/src/agent.ts`) from the seat's view,
  legal actions, log lines and lane previews only. A test plays random games and checks that every
  card name in a seat's text comes from something that seat can see.
- Decisions show their candidates as a numbered list and take a list of numbers, instead of the
  engine's enumeration of every combination.
- The agent can't concede (conceding is left to the human running the experiment).
- `apps/agent/src/mcp.ts` speaks MCP over stdio with no dependencies; Node 26 runs the
  TypeScript directly (its tsconfig enforces `erasableSyntaxOnly`).
- The rules text for players lives in `@acg/content` (`RULES_TEXT`), with numbers taken from the
  engine's rule config.

**Notes from step 5**

- `npm run agent:setup -- <folder>` creates the agent's folder from `apps/agent/template`. The
  instructions are stored as `CLAUDE.template.md`, so Claude Code sessions working on this repo
  don't load them as their own.
- The notes are loaded through `@` imports (`CLAUDE.md` → `notes/index.md` → each file), so a new
  session starts with everything learned so far. The agent adds new files to the index.
- The folder also gets `reference/rules.md` and `reference/cards.md` (every card, with copies per
  shop pile), generated from `@acg/content` on every run and imported by `CLAUDE.md`.
- The settings turn on `blockReadsOutsideWorkingDirectories` and
  `blockWritesOutsideWorkingDirectories`, so the agent's file tools can't leave its folder. In
  the first test, deny rules alone (`Read(//c/…/ACardGameWeb/**)`, the documented form) did not
  stop the agent reading this repo's README. They're kept as a second layer, along with denies for
  shell and web tools, Claude Code's transcripts of work on this repo, and browser profiles (which
  hold the human's seat token).
- After the first games, at the agent's request: every state carries a random code (an HMAC of
  room, seat and version with a secret made at server start), and `act` must quote the code of
  the state it answers. A second move sent in the same message is refused, since the agent hasn't
  seen the code of the state the first move produced. (A plain version number didn't work: the
  agent guessed the next one.) The MCP server also leaves out state sections the agent has
  already seen unchanged, naming them instead; `get_state {full: true}` shows all.

**Decisions (2026-11-30)**

- The agent sees only what a human player would see, during and after the game (no full replay).
- Agent games are untimed and unrated.
- For the experiment the server runs locally.
- Extra conveniences in the agent's text are fine, as long as they only use public information.

### Layout decisions from the first playtest (1080p and 1440p)

- **One card design at every size.** Sizes only change the width. Rules text scales with its
  length, and names are centred.
- **The game screen scales with the window.** Every card size derives from one unit (`--u`, 1% of
  the screen height on 16:9): your hand ≈ 16.5u, the opponent's hand 12.5u, battlefield and shop
  14.5u, piles and leaders 10u, inspector 30u.
- **Hands are fanned.** Yours rises out of the bottom edge (names and art visible; a hovered card
  lifts fully into view). The opponent's sits top-centre, showing known cards face up.
- **Both players' areas mirror each other** (piles, hand, leader, shop). The battlefield is sized
  for the usual 1–4 lanes, and the shop is wide enough for three readable cards.
- **No site navigation or toolbar during a game.** The opponent's area starts at the top edge
  (their hand runs off it, mirroring yours at the bottom; their shop fills the area's height).
  Turn info sits in the battlefield's header with a Log button and a cog menu (sound, pass
  screen, concede, exit); Esc opens the menu, or cancels targeting first.
- **Choices are made on the board.** When every card a decision offers is already on screen (your
  hand, a shop, creatures in combat, or the opponent's hand, which turns face up when revealed),
  you pick it there: candidates glow, the rest dim, the prompt replaces the turn info, and the main
  button confirms. Exactly-one choices answer on click. The card picker dialog is only for
  choices from a pile (discard pile, top of deck, shop pile).

## 6. Decisions log

| Date       | Decision                                                                                                                                                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-29 | Stack: TypeScript + React approved                                                                                                                                                                 |
| 2026-11-29 | Modes: online in the first release, hot-seat for early testing, no bot for now                                                                                                                     |
| 2026-11-29 | Platforms: desktop first; phone UI required before the first release                                                                                                                               |
| 2026-11-29 | Rules: refresh tier chosen at refresh time, with a client-side preference that follows upgrades; choose between 1 currency and 3 life when both are affordable; Archer's double damage is intended |
| 2026-11-29 | Online in the first release includes accounts, rating and a game clock                                                                                                                             |
| 2026-11-29 | The user handles all git operations (commits, branches)                                                                                                                                            |
| 2026-11-30 | Phase 6 includes an agent seat for an AI-opponent experiment: human-equivalent information only, untimed, unrated, local server                                                                    |
| 2026-12-10 | Online for now: anonymous lobby and invite link; one setting, a timer (5:00 bank, +30 s at the end of each turn). Out of time: pass in combat, otherwise end the turn. Accounts later              |
| 2026-12-10 | Clock increment is a minute; minimum 30 s per turn and 10 s per combat decision                                                                                                                    |

## 7. Still open

1. The remaining items in section B of [04](04-issues-and-design-notes.md) (starting life,
   instant supports opening combat, and so on). These have sensible defaults from the legacy code,
   so they don't block anything.
