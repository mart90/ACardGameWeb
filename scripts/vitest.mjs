// Runs Vitest with a normalised working directory.
//
// Windows: a lowercase drive letter in the cwd (common in VS Code terminals, e.g. `c:\...`) makes
// Vitest load its runner twice under differently-cased paths, and every suite fails with
// "Cannot read properties of undefined (reading 'config')". Changing directory inside the Vitest
// config is too late, so we start Vitest from an upper-cased cwd instead.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

let cwd = process.cwd();
if (process.platform === 'win32' && /^[a-z]:/.test(cwd)) {
  cwd = cwd.charAt(0).toUpperCase() + cwd.slice(1);
}

const bin = path.join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], {
  cwd,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
