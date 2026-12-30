// Copyright (c) 2026 Code Infinity
// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { describe, it, expect, beforeEach, afterEach } from './harness';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// `tina4js create` must give every project a working `npm test` on a real DOM.
// Without one, an app (or an agent building it) writes its own DOM stub, and a
// stub that renders once can't tell a live binding from a frozen one: the test
// stays green while the page is broken. These tests run the GENERATED tests
// against the framework source, offline, and prove they fail when a binding is
// frozen.
const ROOT = join(__dirname, '..');
const CLI = join(ROOT, 'bin', 'tina4.js');

function create(dir: string): string {
  execFileSync('node', [CLI, 'create', 'app'], { cwd: dir, stdio: 'pipe' });
  return join(dir, 'app');
}

// Link the project to THIS checkout instead of npm: tina4js resolves to the
// framework source (the generated loader compiles it), happy-dom and esbuild to
// the repo's own copies. No install, no network, no build step.
function linkDeps(app: string): void {
  const nm = join(app, 'node_modules');
  mkdirSync(join(nm, 'tina4js'), { recursive: true });
  writeFileSync(join(nm, 'tina4js', 'package.json'),
    JSON.stringify({ name: 'tina4js', type: 'module', exports: { '.': './index.mjs' } }));
  writeFileSync(join(nm, 'tina4js', 'index.mjs'),
    `export * from ${JSON.stringify(pathToFileURL(join(ROOT, 'src', 'index.ts')).href)};\n`);
  for (const dep of ['happy-dom', 'esbuild']) {
    symlinkSync(join(ROOT, 'node_modules', dep), join(nm, dep), 'junction');
  }
}

// What `npm test` runs, read from the generated package.json so the two can't drift.
function npmTest(app: string) {
  const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf-8'));
  const args = pkg.scripts.test.replace(/^node /, '').match(/"[^"]*"|\S+/g)!.map((a: string) => a.replace(/^"|"$/g, ''));
  // node:test marks its children with NODE_TEST_CONTEXT, which makes a nested
  // `node --test` report to this run instead of printing its own summary.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync('node', args, { cwd: app, encoding: 'utf-8', timeout: 60_000, env });
}

describe('tina4js create: the test scaffold', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'tina4-tests-')); });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  it('writes a real-DOM test setup and wires npm test to it', () => {
    const app = create(dir);
    const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf-8'));
    expect(pkg.scripts.test).toBe('node --import ./tests/support/setup.mjs --test "tests/**/*.test.ts"');
    expect(pkg.devDependencies['happy-dom']).toBeDefined();
    for (const f of ['tests/support/setup.mjs', 'tests/support/ts-loader.mjs', 'tests/home.test.ts', 'tests/app-header.test.ts']) {
      expect(existsSync(join(app, f))).toBe(true);
    }
    // The loader's regex survives the template intact (String.raw keeps the backslash).
    expect(readFileSync(join(app, 'tests/support/ts-loader.mjs'), 'utf-8')).toContain('/\\.(ts|tsx|mts)$/');
    // Node keeps its own console, or every console.log in a test goes silent.
    expect(readFileSync(join(app, 'tests/support/setup.mjs'), 'utf-8')).toContain("'console'");
  });

  it('passes on a fresh project, against the real renderer', () => {
    const app = create(dir);
    linkDeps(app);
    const r = npmTest(app);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('pass 2');
    expect(r.stdout).toContain('fail 0');
  });

  it('goes red when the counter is bound as a value instead of the signal', () => {
    const app = create(dir);
    linkDeps(app);
    const home = join(app, 'src/pages/home.ts');
    const src = readFileSync(home, 'utf-8');
    expect(src).toContain('<span>${count}</span>');
    writeFileSync(home, src.replace('<span>${count}</span>', '<span>${count.value}</span>'));
    const r = npmTest(app);
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain('the counter and its doubled value follow the clicks');
    expect(r.stdout).toContain('fail 1');
  });

  it('goes red when the header reads its title with peek() in render()', () => {
    const app = create(dir);
    linkDeps(app);
    const header = join(app, 'src/components/app-header.ts');
    const src = readFileSync(header, 'utf-8');
    writeFileSync(header, src.replace("${this.prop('title')}", "${this.prop('title').peek()}"));
    const r = npmTest(app);
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain('the header title follows its title attribute');
    expect(r.stdout).toContain('fail 1');
  });
});
