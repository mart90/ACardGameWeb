# ACardGameWeb

Web version of a 2-player combat deckbuilder (MTG × Dominion). It's a rewrite of the legacy
MonoGame client in `../ACardGame`. The name and theme are still to be decided.

## Development

Requires Node 22.13 or later (developed on Node 26).

```sh
npm install
npm run dev          # web app at http://localhost:5173 (add `-- --port 5199` for another port)
npm run server       # game server for online play at http://127.0.0.1:5200 (restarts on changes)
npm test             # Vitest, all workspaces
npm run test:watch
npm run typecheck    # tsc -b across all packages
npm run lint
npm run format       # Prettier
npm run build
```

| Path                 | What it is                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/engine`    | `@acg/engine`: pure, deterministic rules engine (no UI, no I/O, seeded RNG only)                                                           |
| `packages/content`   | `@acg/content`: card names, text, flavor and art references (the retheme layer)                                                            |
| `apps/web`           | `@acg/web`: React + Vite client                                                                                                            |
| `apps/server`        | `@acg/server`: authoritative game server for online play (rooms, seat tokens, WebSocket protocol); saves games to `apps/server/data/`      |
| `apps/agent`         | `@acg/agent`: MCP server that lets an AI agent play one seat of an online game (no dependencies; `node apps/agent/src/mcp.ts`)             |
| `scripts/vitest.mjs` | Runs Vitest from an upper-cased drive path. Vitest breaks on Windows when the cwd is `c:\…` (lowercase), which VS Code terminals often use |

The app opens on game setup (`#/play`): a hot-seat game, or an online game. The card gallery is
at `#/gallery`. In the dev server, the browser console has a scenario loader for checking UI
states without playing up to them:
`__acgDev.loadScenario('midgame' | 'combat' | 'decision' | 'handChoice' | 'pileChoice')` (see
`apps/web/src/game/dev.ts`; not included in production builds).

**Online play:** run `npm run server` and `npm run dev` in two terminals. "Create online game"
gives you an invite link (`#/join/<room>/<token>`) for your opponent; the dev server proxies
`/api` and `/ws` to the game server. Each link is the secret for one seat. Games survive a server
restart, and "Rejoin last online game" reconnects.

## Playing against an AI agent

An AI agent (e.g. Claude Code in its own folder) can take a seat in an online game through the
MCP server in `apps/agent`. It sees exactly what a human in that seat would see, as text, plus
public conveniences (lane outcomes, current currency values), and answers with numbered choices.

**Once:** create the agent's folder (outside this repository):

```sh
npm run agent:setup -- C:/Users/Mart/source/repos/ACardGameAgent
```

It gets a `CLAUDE.md` (how to play, and how to learn between games), the rules and every card
(`reference/`), starter notes, the game tools (`.mcp.json`) and permission settings that keep the
agent to the game tools and its own folder. The reference and the notes are loaded at the start
of every game. Running the command again updates the
instructions and settings, and never touches the agent's notes or game records.

**Each game:**

1. Run `npm run server` and `npm run dev`.
2. Open the Play page, and under **Online game** enter your name, untick **Timer** (the agent
   thinks too slowly for the clock) and click **Create lobby**. Copy the invite link.
3. Start `claude` in the agent's folder and give it the invite link. The game starts as soon as
   the agent joins. Its tools: `join_game`,
   `wait_for_turn`, `get_state`, `act`, `card`, `all_cards`, `rules`, `game_log`. It can't
   concede.
4. After the game, it writes a game record in `games/` and updates its notes.

The seat API underneath (`/api/seat/*`, authorised with `Authorization: Seat <room>/<token>`) is
documented in `apps/server/src/agent-api.ts`.

## Docs

1. [Rules](docs/01-rules.md): the game rules, cross-checked against the legacy engine
2. [Card catalog](docs/02-card-catalog.md): all 89 pool cards plus the basics, with implementation notes
3. [Legacy architecture](docs/03-legacy-architecture.md): how the old code works and lessons for the rewrite
4. [Issues & design notes](docs/04-issues-and-design-notes.md): bugs not to port, open rule questions, theme notes
5. [Implementation plan](docs/05-implementation-plan.md): stack, engine design, UI direction, phases
