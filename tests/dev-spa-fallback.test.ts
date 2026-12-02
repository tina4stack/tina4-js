// Copyright (c) 2026 Code Infinity
// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { describe, it, expect, beforeAll, afterAll } from './harness';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// #43: the scaffold starts the router in history mode, so `tina4js dev` must
// answer a non-file path (a reload on /about) with index.html, not 404.
// Real server, real HTTP: the actual CLI is started in a temp project.
const CLI = join(__dirname, '..', 'bin', 'tina4.js');

// node:http, not fetch: the suite's setup replaces globalThis.fetch with a stub.
function request(url: string, abortAfterHeaders = false): Promise<{ status: number; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = get(url, { headers: { Accept: abortAfterHeaders ? 'text/event-stream' : '*/*' } }, (res) => {
      const out = { status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), body: '' };
      if (abortAfterHeaders) { req.destroy(); resolve(out); return; }
      res.setEncoding('utf8');
      res.on('data', (d) => { out.body += d; });
      res.on('end', () => resolve(out));
    });
    req.on('error', (e) => { if (!abortAfterHeaders) reject(e); });
  });
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });
}

describe('tina4js dev SPA fallback (#43)', () => {
  let dir: string;
  let child: ChildProcess;
  let base: string;
  let log = '';

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'tina4-dev-'));
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'index.html'), '<!DOCTYPE html><html><body><div id="root">SPA-SHELL</div></body></html>');
    writeFileSync(join(dir, 'src/main.ts'), 'console.log("app");\n');
    writeFileSync(join(dir, 'robots.txt'), 'REAL-FILE');
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    child = spawn('node', [CLI, 'dev'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
    child.stdout!.on('data', (d) => { log += d; });
    child.stderr!.on('data', (d) => { log += d; });
    // Wait until the server answers.
    for (let i = 0; i < 100; i++) {
      try { await request(`${base}/`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
    }
    throw new Error(`dev server did not start:\n${log}`);
  });

  afterAll(async () => {
    // Wait for the server to exit: on Windows it holds its cwd open.
    const exited = new Promise((r) => child.once('exit', r));
    child.kill();
    await exited;
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it('serves index.html for a history-mode route (reload on /about)', async () => {
    const res = await request(`${base}/about`);
    expect(res.status).toBe(200);
    expect(res.body).toContain('SPA-SHELL');
  });

  it('serves index.html for a nested history route', async () => {
    const res = await request(`${base}/users/42/edit`);
    expect(res.status).toBe(200);
    expect(res.body).toContain('SPA-SHELL');
  });

  it('still serves a real file as itself, not the shell', async () => {
    const res = await request(`${base}/robots.txt`);
    expect(res.status).toBe(200);
    expect(res.body).toBe('REAL-FILE');
  });

  it('still serves the built bundle', async () => {
    const res = await request(`${base}/dist/main.js`);
    expect(res.status).toBe(200);
    expect(res.body).toContain('console.log');
  });

  it('keeps the esbuild live-reload channel (/esbuild is an event stream, not the shell)', async () => {
    const res = await request(`${base}/esbuild`, true);
    expect(res.status).toBe(200);
    expect(res.type).toContain('text/event-stream');
  });
});
