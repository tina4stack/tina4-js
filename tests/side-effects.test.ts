// Copyright (c) 2026 Code Infinity
// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { describe, it, expect, beforeEach, afterEach } from './harness';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// `import 'tina4js/debug'` is a side-effect import: it turns the overlay on.
// package.json says "sideEffects": false for tree-shaking, and a bundler that
// honours that flag drops a bare import of a side-effect-free module - esbuild
// warns "Ignoring this import" and the overlay never loads in a built app. This
// bundles the import the way an app does, through the package, and checks the
// overlay survives.
const ROOT = join(__dirname, '..');

describe('package side effects', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'tina4-side-effects-'));
    mkdirSync(join(dir, 'node_modules'));
    symlinkSync(ROOT, join(dir, 'node_modules', 'tina4js'), 'junction');
  });
  afterEach(() => {
    // Remove the LINK first and never recurse through it: it points at this repo.
    const link = join(dir, 'node_modules', 'tina4js');
    try { unlinkSync(link); } catch { rmdirSync(link); }
    rmSync(dir, { recursive: true, force: true });
  });

  function bundle(source: string) {
    writeFileSync(join(dir, 'main.js'), source);
    return buildSync({
      entryPoints: [join(dir, 'main.js')], bundle: true, minify: true, format: 'esm',
      write: false, logLevel: 'silent', absWorkingDir: dir,
    });
  }

  it("a bundled app keeps import 'tina4js/debug'", () => {
    const r = bundle("import 'tina4js/debug';\nimport { signal } from 'tina4js';\nexport const s = signal(1);\n");
    expect(r.warnings.map((w) => w.id)).not.toContain('ignored-bare-import');
    expect(r.outputFiles[0].text).toContain('Debug overlay enabled');
  });

  it('a bundled app still drops modules it does not import', () => {
    // The flag still does its job for everything else.
    const r = bundle("import { signal } from 'tina4js';\nexport const s = signal(1);\n");
    expect(r.outputFiles[0].text).not.toContain('Debug overlay enabled');
    expect(r.outputFiles[0].text).not.toContain('serviceWorker');
  });
});
