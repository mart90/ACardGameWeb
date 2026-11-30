import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { permissionPath, setupAgentFolder } from '../src/setup';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

let dir: string | null = null;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

describe('agent folder setup', () => {
  it('writes permission paths the way Claude Code matches absolute paths', () => {
    expect(permissionPath('C:\\Users\\Mart\\repo')).toBe('//c/Users/Mart/repo');
    expect(permissionPath('/home/mart/repo')).toBe('//home/mart/repo');
  });

  it('creates the instructions, notes, game tools and settings', () => {
    dir = mkdtempSync(path.join(tmpdir(), 'acg-agent-'));
    const result = setupAgentFolder(dir);
    expect(result.created).toEqual(
      expect.arrayContaining([
        'CLAUDE.md',
        '.mcp.json',
        '.claude/settings.json',
        'reference/rules.md',
        'reference/cards.md',
        'notes/index.md',
        'notes/strategy.md',
        'games/README.md',
      ]),
    );
    const claude = readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    expect(claude).toContain('@notes/index.md');
    expect(claude).toContain('@reference/rules.md');
    expect(claude).toContain('@reference/cards.md');
    expect(readFileSync(path.join(dir, 'reference', 'rules.md'), 'utf8')).toMatch(/^# Rules/);
    const cards = readFileSync(path.join(dir, 'reference', 'cards.md'), 'utf8');
    expect(cards).toMatch(/^# Cards/);
    expect(cards).toContain('Knight (Creature — Cavalry, cost 5, 4/3, 2 copies)');

    const mcp = JSON.parse(readFileSync(path.join(dir, '.mcp.json'), 'utf8'));
    expect(mcp.mcpServers['acg-game'].args[0]).toMatch(/apps\/agent\/src\/mcp\.ts$/);

    const settings = JSON.parse(readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8'));
    expect(settings.permissions.allow).toContain('mcp__acg-game__*');
    // Everything outside the folder is off limits, whatever the path looks like.
    expect(settings.permissions.blockReadsOutsideWorkingDirectories).toBe(true);
    expect(settings.permissions.blockWritesOutsideWorkingDirectories).toBe(true);
    expect(settings.permissions.deny).toEqual(
      expect.arrayContaining(['Bash', 'WebFetch', `Read(${permissionPath(REPO)}/**)`]),
    );
    // Transcripts of work on the game, and browser storage (the human's seat token).
    expect(settings.permissions.deny.join(' ')).toMatch(/\.claude\/projects\/\*ACardGameWeb\*/);
    expect(settings.permissions.deny.join(' ')).toMatch(/Google\/Chrome/);
  });

  it("updates instructions and settings but never the agent's notes", () => {
    dir = mkdtempSync(path.join(tmpdir(), 'acg-agent-'));
    setupAgentFolder(dir);
    const strategy = path.join(dir, 'notes', 'strategy.md');
    writeFileSync(strategy, '# Strategy\n\nBuy Gold early.\n');
    const again = setupAgentFolder(dir);
    expect(again.kept).toContain('notes/strategy.md');
    expect(again.updated).toEqual(
      expect.arrayContaining([
        'CLAUDE.md',
        '.mcp.json',
        '.claude/settings.json',
        'reference/cards.md',
      ]),
    );
    expect(readFileSync(strategy, 'utf8')).toContain('Buy Gold early.');
  });

  it('refuses a folder inside this repository', () => {
    expect(() => setupAgentFolder(path.join(REPO, 'agent-folder'))).toThrow(/outside/);
  });
});
