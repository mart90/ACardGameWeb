/*
 * Creates (or updates) a folder for an AI player:
 *
 *   npm run agent:setup -- <folder> [--server http://127.0.0.1:5200]
 *
 * The folder gets a CLAUDE.md (how to play and learn), the rules and every card (reference/,
 * loaded at the start of each game), starter notes, the game tools (.mcp.json) and permission
 * settings that keep the agent to the game tools and its own folder. Run it again to update
 * everything except the agent's own notes and game records, which are never overwritten.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cardsReference, RULES_TEXT } from '@acg/content';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(HERE, '..', 'template');
const REPO = path.resolve(HERE, '..', '..', '..');
const MCP_SERVER = path.join(HERE, 'mcp.ts');
const DEFAULT_SERVER = 'http://127.0.0.1:5200';

/**
 * A path in the form Claude Code permission rules use for absolute paths: `//` then the path in
 * POSIX form, with a Windows drive as its first segment (C:\Users → //c/Users).
 */
export function permissionPath(absolute: string): string {
  const posix = absolute.replace(/\\/g, '/');
  const drive = /^([A-Za-z]):\//.exec(posix);
  return drive ? `//${drive[1]!.toLowerCase()}/${posix.slice(3)}` : `/${posix}`;
}

const forwardSlashes = (p: string) => p.replace(/\\/g, '/');

export interface SetupResult {
  created: string[];
  updated: string[];
  kept: string[];
}

export function setupAgentFolder(target: string, server = DEFAULT_SERVER): SetupResult {
  const folder = path.resolve(target);
  const relative = path.relative(REPO, folder);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    throw new Error(
      "The agent's folder must be outside this repository, so it can't read the game.",
    );
  }
  const result: SetupResult = { created: [], updated: [], kept: [] };
  const write = (file: string, content: string) => {
    const full = path.join(folder, file);
    (existsSync(full) ? result.updated : result.created).push(file);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  };

  // Instructions and settings are ours: always written.
  mkdirSync(folder, { recursive: true });
  const claudeMd = path.join(folder, 'CLAUDE.md');
  (existsSync(claudeMd) ? result.updated : result.created).push('CLAUDE.md');
  copyFileSync(path.join(TEMPLATE, 'CLAUDE.template.md'), claudeMd);

  // Public reference: the rules and every card. Regenerated, so it follows game changes.
  write('reference/rules.md', RULES_TEXT);
  write('reference/cards.md', cardsReference());

  write(
    '.mcp.json',
    `${JSON.stringify(
      {
        mcpServers: {
          'acg-game': {
            command: 'node',
            args: [forwardSlashes(MCP_SERVER)],
            env: { ACG_SERVER: server },
          },
        },
      },
      null,
      2,
    )}\n`,
  );

  // The agent may use the game tools and edit its own notes. It may not run commands or use the
  // web. On top of blocking everything outside its folder, these are denied by name: this
  // repository and the legacy one (game code, saved games, seat tokens), Claude Code's
  // transcripts of work on this repository, and browser profiles (a browser's storage holds the
  // seat token of the human's last online game).
  const home = os.homedir();
  const offLimits = [
    REPO,
    path.resolve(REPO, '..', 'ACardGame'),
    path.join(home, '.claude', 'projects', `*${path.basename(REPO)}*`),
    path.join(home, 'AppData', 'Local', 'Google', 'Chrome'),
    path.join(home, 'AppData', 'Local', 'Microsoft', 'Edge'),
    path.join(home, 'AppData', 'Roaming', 'Mozilla'),
  ].map(permissionPath);
  write(
    '.claude/settings.json',
    `${JSON.stringify(
      {
        enabledMcpjsonServers: ['acg-game'],
        permissions: {
          // Claude's file tools refuse anything outside this folder, whatever the path.
          blockReadsOutsideWorkingDirectories: true,
          blockWritesOutsideWorkingDirectories: true,
          allow: ['mcp__acg-game__*', 'Edit(notes/**)', 'Edit(games/**)'],
          deny: [
            'Bash',
            'PowerShell',
            'WebFetch',
            'WebSearch',
            ...offLimits.flatMap((p) => [`Read(${p}/**)`, `Edit(${p}/**)`]),
          ],
        },
      },
      null,
      2,
    )}\n`,
  );

  // Notes and game records belong to the agent: only created when missing.
  for (const dir of ['notes', 'games']) {
    for (const file of readdirSync(path.join(TEMPLATE, dir))) {
      const name = `${dir}/${file}`;
      const full = path.join(folder, dir, file);
      if (existsSync(full)) {
        result.kept.push(name);
        continue;
      }
      mkdirSync(path.dirname(full), { recursive: true });
      copyFileSync(path.join(TEMPLATE, dir, file), full);
      result.created.push(name);
    }
  }
  return result;
}

// Command line ---------------------------------------------------------------------------------

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const serverFlag = args.indexOf('--server');
  const server = serverFlag >= 0 ? args.splice(serverFlag, 2)[1] : undefined;
  const target = args[0];
  if (!target) {
    console.error('Usage: npm run agent:setup -- <folder> [--server http://127.0.0.1:5200]');
    process.exit(1);
  }
  try {
    const { created, updated, kept } = setupAgentFolder(target, server ?? DEFAULT_SERVER);
    console.log(`Agent folder: ${path.resolve(target)}`);
    if (created.length) console.log(`  created: ${created.join(', ')}`);
    if (updated.length) console.log(`  updated: ${updated.join(', ')}`);
    if (kept.length) console.log(`  kept (the agent's own): ${kept.join(', ')}`);
    console.log('\nNext: start the game server (npm run server), create an online game, then run');
    console.log('`claude` in that folder and give it the invite link.');
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
