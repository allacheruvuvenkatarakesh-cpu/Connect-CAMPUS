#!/usr/bin/env node
/**
 * Phase 11 type check for a JavaScript code base.
 * Runs the TypeScript compiler over all JS/JSX (allowJs + checkJs, no emit) and FAILS on the error
 * classes that are real bugs in plain JavaScript:
 *   TS2304/TS2552  name not defined (typo, missing import)
 *   TS2305/TS2724  imported name not exported by the module
 *   TS2307         module not found
 *   TS2554/TS2555  wrong number of arguments to a local function
 * Other checkJs diagnostics (inferred-type complaints) are counted but not fatal, because the code
 * has no type annotations.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FATAL = new Set(['TS2304', 'TS2552', 'TS2305', 'TS2724', 'TS2307', 'TS2554', 'TS2555']);
const projects = [
  { name: 'backend', include: ['backend/src/**/*.js', 'backend/scripts/**/*.js'], lib: ['es2023'], types: ['node'] },
  { name: 'gateway-agent', include: ['gateway-agent/src/**/*.js'], lib: ['es2023'], types: ['node'] },
  { name: 'frontend', include: ['frontend/src/**/*.js', 'frontend/src/**/*.jsx'], lib: ['es2023', 'dom', 'dom.iterable'], types: [], jsx: 'react-jsx', exclude: ['frontend/src/**/*.test.js', 'frontend/src/**/*.test.jsx'] },
];
const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
let failed = 0;
for (const p of projects) {
  const cfg = path.join(os.tmpdir(), `cc-typecheck-${p.name}.json`);
  fs.writeFileSync(
    cfg,
    JSON.stringify({
      compilerOptions: { allowJs: true, checkJs: true, noEmit: true, module: 'esnext', moduleResolution: 'bundler', target: 'es2022', lib: p.lib, skipLibCheck: true, types: p.types.filter((t) => fs.existsSync(path.join(root, 'node_modules', '@types', t))), ...(p.jsx ? { jsx: p.jsx } : {}), resolveJsonModule: true },
      include: p.include.map((g) => path.join(root, g)),
      exclude: (p.exclude || []).map((g) => path.join(root, g)),
    }),
  );
  const r = spawnSync(process.execPath, [tsc, '-p', cfg], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const lines = (r.stdout + r.stderr).split('\n').filter((l) => /error TS\d+/.test(l) && !l.includes('node_modules'));
  const fatal = lines.filter((l) => FATAL.has(l.match(/error (TS\d+)/)[1]));
  console.log(`${p.name}: ${fatal.length} fatal, ${lines.length - fatal.length} informational`);
  for (const l of fatal) console.log(`  ${l.replace(root + path.sep, '')}`);
  failed += fatal.length;
}
process.exit(failed ? 1 : 0);
