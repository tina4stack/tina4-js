// Copyright (c) 2026 Code Infinity
// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { describe, it, expect } from './harness';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { gzipSync } from 'zlib';

// The bundle-size gate. Each module is weighed the way a browser loads the ES
// build: the entry file plus every chunk it imports, each gzipped on its own and
// summed - the bytes on the wire.
//
// Weighing the entry file alone is what this gate used to do, and since the
// build moved to esbuild code splitting an entry is a 60-260 byte stub that only
// imports its chunks: core "weighed" 0.18 KB while a browser loaded 3.8 KB. No
// budget could fail. Budgets are the size measured at 1.7.7 plus about 15%,
// rounded up to the next 0.5 KB, so real growth turns this red.

function built(path: string): Buffer {
  if (!existsSync(path)) {
    throw new Error(`${path} not found — the bundle-size gate requires a production build`);
  }
  return readFileSync(path);
}

/** The entry plus every chunk it statically imports, transitively. */
function loadedFiles(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  const src = built(entry).toString('utf-8');
  for (const m of src.matchAll(/(?:from|import)\s*["'](\.\/[^"']+)["']/g)) {
    loadedFiles(join(dirname(entry), m[1]), seen);
  }
  return seen;
}

function weigh(name: string, entry: string): { kb: number; files: number } {
  const files = [...loadedFiles(entry)];
  const bytes = files.reduce((sum, f) => sum + gzipSync(built(f), { level: 9 }).length, 0);
  const kb = bytes / 1024;
  console.log(`${name}: ${kb.toFixed(2)} KB gzip across ${files.length} file(s)`);
  return { kb, files: files.length };
}

const BUDGETS: Array<[string, string, number]> = [
  // [module, entry, budget KB]   measured at 1.7.7
  ['core', './dist/core.es.js', 4.5],         // 3.80
  ['router', './dist/router.es.js', 3],       // 2.24
  ['api', './dist/api.es.js', 1.5],           // 1.10
  ['pwa', './dist/pwa.es.js', 2],             // 1.34
  ['ws', './dist/ws.es.js', 2],               // 1.71
  ['sse', './dist/sse.es.js', 3],             // 2.44
  ['ai', './dist/ai.es.js', 3.5],             // 2.89
  ['storage', './dist/storage.es.js', 3],     // 2.36
  ['i18n', './dist/i18n.es.js', 2.5],         // 1.93
  ['rtc', './dist/rtc.es.js', 5],             // 4.25
  ['push', './dist/push.es.js', 1],           // 0.84
];

describe('bundle size', () => {
  for (const [name, entry, budget] of BUDGETS) {
    it(`${name}, with every chunk it loads, is under ${budget} KB gzipped`, () => {
      expect(weigh(name, entry).kb).toBeLessThan(budget);
    });
  }

  it('core is weighed with its chunks, not as the bare entry stub', () => {
    // Guards the gate itself: if the walk stopped following imports, core would
    // weigh as one ~0.2 KB file again and every budget would pass by default.
    const { kb, files } = weigh('core (walk check)', './dist/core.es.js');
    expect(files).toBeGreaterThan(1);
    expect(kb).toBeGreaterThan(gzipSync(built('./dist/core.es.js'), { level: 9 }).length / 1024 * 4);
  });

  it('the script-tag bundle (dist/tina4js.min.js) is under 15 KB gzipped', () => {
    // Everything in one file: 12.86 KB at 1.7.7.
    const kb = gzipSync(built('./dist/tina4js.min.js'), { level: 9 }).length / 1024;
    console.log(`IIFE bundle: ${kb.toFixed(2)} KB gzip`);
    expect(kb).toBeLessThan(15);
  });

  it('the tina4js barrel entry itself stays a thin re-export (under 0.5 KB)', () => {
    // This one IS about the entry file: importing 'tina4js' must not add code
    // of its own on top of the modules it re-exports.
    const gz = gzipSync(built('./dist/tina4.es.js'), { level: 9 }).length / 1024;
    console.log(`Re-export barrel entry: ${gz.toFixed(2)} KB gzip`);
    expect(gz).toBeLessThan(0.5);
  });
});
