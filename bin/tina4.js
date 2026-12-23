#!/usr/bin/env node
// Copyright (c) 2026 Code Infinity
// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.


/**
 * Tina4 CLI — Project scaffolding and build tooling.
 *
 * Usage:
 *   npx tina4js create <name>           Scaffold a new project
 *   npx tina4js create <name> --pwa     Include PWA support
 *   npx tina4js generate page <name>  Scaffold a reactive page
 *   npx tina4js generate component <name>  Scaffold a Web Component
 *   npx tina4js build                 Production build
 *   npx tina4js dev                   Package-level fallback dev server
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = process.argv.slice(2);
const command = args[0];

// ── Colors (no dependencies) ────────────────────────────────────────

const c = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

// ── Commands ────────────────────────────────────────────────────────

if (!command || command === '--help' || command === '-h') {
  printHelp();
  process.exit(0);
}

switch (command) {
  case 'create':
    createProject(args[1], args.includes('--pwa'), args.includes('--css'));
    break;
  case 'dev':
    runDev().catch((e) => { console.error(e); process.exit(1); });
    break;
  case 'build':
    runBuild(args.includes('--target') ? args[args.indexOf('--target') + 1] : null).catch((e) => { console.error(e); process.exit(1); });
    break;
  case 'generate':
  case 'g':
    runGenerate(args.slice(1));
    break;
  default:
    console.error(`Unknown command: ${command}\n`);
    printHelp();
    process.exit(1);
}

// ── Create ──────────────────────────────────────────────────────────

function createProject(name, withPwa, withCss) {
  if (!name) {
    console.error('Usage: tina4 create <project-name>');
    process.exit(1);
  }

  const projectDir = path.resolve(process.cwd(), name);
  const projectName = path.basename(projectDir);

  if (fs.existsSync(projectDir)) {
    console.error(`Directory "${name}" already exists.`);
    process.exit(1);
  }

  console.log(`\n${c.bold('Creating')} ${c.cyan(projectName)}...\n`);

  // Create directory structure
  const dirs = [
    'src/components',
    'src/routes',
    'src/pages',
    'src/public/css',
  ];
  for (const dir of dirs) {
    fs.mkdirSync(path.join(projectDir, dir), { recursive: true });
  }

  // ── package.json ──────────────────────────────────────────────

  const pkg = {
    name: projectName,
    version: '0.1.0',
    private: true,
    type: 'module',
    scripts: {
      dev: 'tina4js dev',
      build: 'tina4js build',
      'build:php': 'tina4js build --target php',
      'build:python': 'tina4js build --target python',
      typecheck: 'tsc --noEmit',
      // Real DOM (happy-dom) + the real renderer; see tests/support/setup.mjs.
      test: 'node --import ./tests/support/setup.mjs --test "tests/**/*.test.ts"',
    },
    dependencies: {
      tina4js: '^1.7.6',
      ...(withCss ? { 'tina4-css': '^2.0.0' } : {}),
    },
    devDependencies: {
      // esbuild is the build tool `tina4js dev/build` runs; the framework stays
      // zero-dependency, so the bundler lives in the project's devDeps.
      esbuild: '^0.28.2',
      // The DOM the tests run in - the same one tina4js tests itself with.
      'happy-dom': '^21.0.4',
      typescript: '^5.4.0',
    },
  };
  writeFile(projectDir, 'package.json', JSON.stringify(pkg, null, 2));

  // ── tsconfig.json ─────────────────────────────────────────────

  const tsconfig = {
    compilerOptions: {
      target: 'ES2020',
      module: 'ESNext',
      moduleResolution: 'bundler',
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      forceConsistentCasingInFileNames: true,
      lib: ['ES2020', 'DOM', 'DOM.Iterable'],
      baseUrl: '.',
      paths: { '@/*': ['src/*'] },
    },
    include: ['src/**/*.ts'],
  };
  writeFile(projectDir, 'tsconfig.json', JSON.stringify(tsconfig, null, 2));

  // ── index.html ────────────────────────────────────────────────

  writeFile(projectDir, 'index.html', `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${projectName}</title>
  ${withCss
    ? '<link rel="stylesheet" href="/node_modules/tina4-css/dist/tina4.min.css">'
    : '<link rel="stylesheet" href="/src/public/css/default.css">'}
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/dist/main.js"></script>
  <script>new EventSource('/esbuild').addEventListener('change', () => location.reload())</script>
</body>
</html>
`);

  // ── src/main.ts ───────────────────────────────────────────────

  let mainTs = `// Debug overlay first - so it tracks every signal, including the module-level
// store signals created during the imports below (Ctrl+Shift+D to toggle).
import 'tina4js/debug';
import { signal, computed, html, route, router, navigate, api } from 'tina4js';
import './routes/index';
`;

  if (withPwa) {
    mainTs += `import { pwa } from 'tina4js';

pwa.register({
  name: '${projectName}',
  shortName: '${projectName}',
  themeColor: '#1a1a2e',
  cacheStrategy: 'network-first',
  precache: ['/', '/src/public/css/default.css'],
});
`;
  }

  mainTs += `
// Configure API (uncomment to connect to tina4-php/python backend)
// api.configure({ baseUrl: '/api', auth: true });

// Start router
router.start({ target: '#root', mode: 'history' });
`;
  writeFile(projectDir, 'src/main.ts', mainTs);

  // ── src/routes/index.ts ───────────────────────────────────────

  writeFile(projectDir, 'src/routes/index.ts', `import { route, navigate, html, signal, computed } from 'tina4js';
import { homePage } from '../pages/home';

// Home
route('/', homePage);

// About
route('/about', () => html\`
  <div class="page">
    <h1>About</h1>
    <p>Built with <a href="https://github.com/tina4stack/tina4-js">tina4-js</a> — an under-4KB core, reactive framework.</p>
    <a href="/">Back home</a>
  </div>
\`);

// 404
route('*', () => html\`
  <div class="page">
    <h1>404</h1>
    <p>Page not found.</p>
    <a href="/">Go home</a>
  </div>
\`);
`);

  // ── src/pages/home.ts ─────────────────────────────────────────

  writeFile(projectDir, 'src/pages/home.ts', `import { signal, computed, html } from 'tina4js';

export function homePage() {
  const count = signal(0);
  const doubled = computed(() => count.value * 2);

  return html\`
    <div class="page">
      <h1>Welcome to \${document.title}</h1>
      <p>Edit <code>src/pages/home.ts</code> to get started.</p>

      <div class="counter">
        <button @click=\${() => count.value--}>-</button>
        <span>\${count}</span>
        <button @click=\${() => count.value++}>+</button>
      </div>
      <p class="muted">Doubled: \${doubled}</p>

      <nav>
        <a href="/about">About</a>
      </nav>
    </div>
  \`;
}
`);

  // ── src/components/app-header.ts ──────────────────────────────

  writeFile(projectDir, 'src/components/app-header.ts', `import { Tina4Element, html } from 'tina4js';

class AppHeader extends Tina4Element {
  static props = { title: String };
  static styles = \`
    :host { display: block; padding: 1rem 0; border-bottom: 1px solid #e5e7eb; margin-bottom: 2rem; }
    h1 { margin: 0; font-size: 1.5rem; }
    nav { display: flex; gap: 1rem; margin-top: 0.5rem; }
    a { color: #2563eb; text-decoration: none; }
    a:hover { text-decoration: underline; }
  \`;

  render() {
    return html\`
      <h1>\${this.prop('title')}</h1>
      <nav>
        <a href="/">Home</a>
        <a href="/about">About</a>
      </nav>
    \`;
  }
}

customElements.define('app-header', AppHeader);
`);

  // ── tests/ - real DOM, real renderer ──────────────────────────

  writeTestScaffold(projectDir);

  // ── src/public/css/default.css ────────────────────────────────

  writeFile(projectDir, 'src/public/css/default.css', `/* Tina4 default styles */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: system-ui, -apple-system, sans-serif;
  line-height: 1.6;
  color: #1f2937;
  background: #ffffff;
  max-width: 800px;
  margin: 0 auto;
  padding: 2rem;
}

h1 { font-size: 2rem; margin-bottom: 0.5rem; }
p { margin-bottom: 1rem; }
a { color: #2563eb; }
code { background: #f3f4f6; padding: 0.2em 0.4em; border-radius: 4px; font-size: 0.9em; }

.page { padding: 2rem 0; }
.muted { color: #6b7280; font-size: 0.875rem; }

.counter {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 1.5rem 0;
}

.counter button {
  width: 40px;
  height: 40px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: #f9fafb;
  font-size: 1.25rem;
  cursor: pointer;
  transition: background 0.15s;
}

.counter button:hover { background: #e5e7eb; }

.counter span {
  font-size: 2rem;
  font-weight: bold;
  min-width: 3rem;
  text-align: center;
}

nav { margin: 1.5rem 0; display: flex; gap: 1rem; }
`);

  // ── .gitignore ────────────────────────────────────────────────

  writeFile(projectDir, '.gitignore', `node_modules/
dist/
*.tsbuildinfo
`);

  // ── TINA4.md (AI context) ─────────────────────────────────────

  writeFile(projectDir, 'TINA4.md', getTina4ContextMd());

  // ── Done ──────────────────────────────────────────────────────

  console.log(`  ${c.green('✓')} Created project structure`);
  console.log(`  ${c.green('✓')} package.json, tsconfig`);
  console.log(`  ${c.green('✓')} index.html (esbuild bundle + live-reload)`);
  console.log(`  ${c.green('✓')} Home page with reactive counter`);
  console.log(`  ${c.green('✓')} Router with /, /about, 404`);
  console.log(`  ${c.green('✓')} AppHeader web component`);
  console.log(`  ${c.green('✓')} ${withCss ? 'tina4-css (full CSS framework)' : 'Default CSS'}`);
  console.log(`  ${c.green('✓')} Tests on a real DOM (happy-dom): npm test`);
  console.log(`  ${c.green('✓')} TINA4.md (AI context file)`);
  if (withPwa) console.log(`  ${c.green('✓')} PWA support (service worker + manifest)`);
  if (withCss) console.log(`  ${c.green('✓')} tina4-css@2.0.0 — grid, buttons, forms, tables, cards`);

  console.log(`\n${c.bold('Next steps:')}\n`);
  console.log(`  cd ${projectName}`);
  console.log(`  npm install`);
  console.log(`  npm test`);
  console.log(`  npm run dev\n`);
}

// ── Test scaffold ───────────────────────────────────────────────────
//
// Every new project gets a working `npm test`: happy-dom on the Node globals, an
// esbuild TypeScript loader, and two tests that CHANGE something and check the DOM
// followed. A test that only checks the first render can't see a frozen binding,
// and a hand-written DOM stub can't either - which is how apps ended up green
// while broken. String.raw keeps the loader's regex backslashes intact.

// A function, not a const: the CLI dispatches at the top of this module, before
// a const declared down here would exist.
function testScaffoldFiles() {
  return {
    'tests/support/setup.mjs': String.raw`// Test setup, generated by tina4js. 'npm test' loads it before every test file.
//
// It puts a real DOM (happy-dom) on the Node globals and registers a TypeScript
// loader, so each test runs the REAL tina4js renderer against the REAL app code.
// Don't swap it for a hand-written DOM stub: a stub that renders once can't tell
// a live binding from a frozen one, and the test stays green while the page is
// broken.
import { register } from 'node:module';
import { GlobalWindow } from 'happy-dom';

register('./ts-loader.mjs', import.meta.url);

const window = new GlobalWindow({ url: 'http://localhost/' });

// Node keeps its own console, timers and module plumbing; the DOM comes from
// the window. (Copy the window's console and every console.log goes silent.)
const KEEP_NODE = new Set([
  'global', 'globalThis', 'process', 'require', 'module', 'exports',
  '__dirname', '__filename', 'Buffer', 'console', 'queueMicrotask',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'setImmediate', 'clearImmediate',
]);

for (const key of Object.getOwnPropertyNames(window)) {
  if (KEEP_NODE.has(key)) continue;
  try {
    const desc = Object.getOwnPropertyDescriptor(window, key);
    if (desc && (desc.get || desc.set)) Object.defineProperty(globalThis, key, desc);
    else globalThis[key] = window[key];
  } catch { /* a few window properties are read-only */ }
}
globalThis.window = window;
globalThis.document = window.document;
`,
    'tests/support/ts-loader.mjs': String.raw`// TypeScript loader for 'node --test', generated by tina4js. It uses esbuild,
// which the project already has for 'tina4js build', so tests need nothing new
// to compile. It resolves the bundler-style imports the app uses
// ('../pages/home' -> home.ts, '@/components/x' -> src/components/x.ts) and
// transpiles .ts on load.
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';

const EXTS = ['.ts', '.tsx', '.mts', '.js', '.mjs'];
const SRC = new URL('../../src/', import.meta.url);

function isFile(p) {
  try { return statSync(p).isFile(); } catch { return false; }
}

export async function resolve(specifier, context, next) {
  let target = null;
  if (specifier.startsWith('@/')) target = new URL(specifier.slice(2), SRC);
  else if (specifier.startsWith('.') || specifier.startsWith('/')) {
    target = new URL(specifier, context.parentURL ?? pathToFileURL(process.cwd() + '/'));
  }
  if (target) {
    const p = fileURLToPath(target);
    for (const c of [p, ...EXTS.map((e) => p + e), ...EXTS.map((e) => p + '/index' + e)]) {
      if (isFile(c)) return { url: pathToFileURL(c).href, shortCircuit: true };
    }
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (/\.(ts|tsx|mts)$/.test(url)) {
    const path = fileURLToPath(url);
    const { code } = transformSync(readFileSync(path, 'utf8'), {
      loader: url.endsWith('.tsx') ? 'tsx' : 'ts',
      format: 'esm',
      target: 'es2020',
      sourcefile: path,
    });
    return { format: 'module', source: code, shortCircuit: true };
  }
  return next(url, context);
}
`,
    'tests/home.test.ts': String.raw`// Generated by tina4js. Reactivity is the thing under test, so this clicks the
// real buttons and reads the real DOM. If the counter were bound as count.value
// instead of count, it would render once and freeze, and this test goes red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homePage } from '../src/pages/home';

test('the counter and its doubled value follow the clicks', (t) => {
  // The page may start timers (animations); fake them so the run can finish.
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  document.body.replaceChildren(homePage());

  const [minus, plus] = document.querySelectorAll<HTMLButtonElement>('.counter button');
  const count = () => document.querySelector('.counter span')?.textContent;
  const doubled = () => document.querySelector('p.muted')?.textContent;

  assert.equal(count(), '0');
  plus.click();
  plus.click();
  assert.equal(count(), '2');
  assert.equal(doubled(), 'Doubled: 4');
  minus.click();
  assert.equal(count(), '1');
  assert.equal(doubled(), 'Doubled: 2');
});
`,
    'tests/app-header.test.ts': String.raw`// Generated by tina4js. A component test: mount the real element, change what
// it depends on, and check the DOM followed. A test that only checks the first
// render can't catch a binding that never updates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/components/app-header';

test('the header title follows its title attribute', () => {
  const el = document.createElement('app-header');
  el.setAttribute('title', 'First');
  document.body.replaceChildren(el);

  const title = () => el.shadowRoot?.querySelector('h1')?.textContent;
  assert.equal(title(), 'First');
  el.setAttribute('title', 'Second');
  assert.equal(title(), 'Second');
});
`,
  };
}

function writeTestScaffold(projectDir) {
  for (const [rel, content] of Object.entries(testScaffoldFiles())) {
    writeFile(projectDir, rel, content);
  }
}

// ── esbuild app bundler (no Vite) ───────────────────────────────────
//
// The app build runs on esbuild alone - the same engine the framework library
// builds with (scripts/build.mjs) and the examples use (examples/*/build.mjs).
// An app's entry is src/main.ts; `@` resolves to src/ (matching tsconfig
// paths), and `tina4js` resolves from the project's node_modules like any dep.

async function loadEsbuild() {
  try {
    return await import('esbuild');
  } catch {
    console.error(`${c.red('✗')} esbuild not found. Install project deps first: ${c.cyan('npm install')}`);
    process.exit(1);
  }
}

function appEsbuildOptions(cwd, { outfile, minify, sourcemap }) {
  return {
    entryPoints: [path.join(cwd, 'src', 'main.ts')],
    bundle: true,
    format: 'esm',
    target: 'es2021',
    sourcemap,
    minify,
    // 'tina4js/debug' is an intentional side-effect import (it registers the dev
    // overlay); keep it, even though the framework marks debug side-effect-free
    // for its own library tree-shaking.
    ignoreAnnotations: true,
    outfile,
    alias: { '@': path.join(cwd, 'src') },
    absWorkingDir: cwd,
    logLevel: 'info',
  };
}

// ── Dev ─────────────────────────────────────────────────────────────

async function runDev() {
  const cwd = process.cwd();
  const { context } = await loadEsbuild();
  const port = Number(process.env.PORT) || 3000;
  console.log(`\n${c.cyan('Starting dev server (esbuild)...')}\n`);
  const ctx = await context(
    appEsbuildOptions(cwd, { outfile: path.join(cwd, 'dist', 'main.js'), minify: false, sourcemap: true }),
  );
  await ctx.watch();
  // The scaffold's router runs in history mode, so a reload on /about asks for a
  // path that is not a file. esbuild's `fallback` answers only when no file
  // matches, so real files and the /esbuild live-reload channel are untouched.
  const { hosts, port: servedPort } = await ctx.serve({ servedir: cwd, port, fallback: path.join(cwd, 'index.html') });
  const host = hosts[0] ?? 'localhost';
  console.log(`  ${c.green('▶')} http://${host}:${servedPort}  — watching src/, live-reload via /esbuild\n`);
}

// ── Build ───────────────────────────────────────────────────────────

async function runBuild(target) {
  if (target === 'php' || target === 'python') {
    await buildForBackend(target);
    return;
  }
  const cwd = process.cwd();
  const { build } = await loadEsbuild();
  console.log(`\n${c.cyan('Building for production (esbuild)...')}\n`);
  await build(
    appEsbuildOptions(cwd, { outfile: path.join(cwd, 'dist', 'main.js'), minify: true, sourcemap: false }),
  );
  console.log(`\n${c.green('✓')} Build complete — output in dist/main.js\n`);
}

async function buildForBackend(target) {
  const cwd = process.cwd();
  const outDir = path.join(cwd, 'src', 'public', 'js');
  const { build } = await loadEsbuild();

  console.log(`\n${c.cyan(`Building for tina4-${target}...`)}\n`);

  // Ensure output directory exists
  fs.mkdirSync(outDir, { recursive: true });

  // Build with esbuild, output to src/public/js/tina4.es.js (the path the twig
  // template below points at).
  await build(
    appEsbuildOptions(cwd, { outfile: path.join(outDir, 'tina4.es.js'), minify: true, sourcemap: false }),
  );

  // Generate index.twig from index.html
  const indexHtml = path.join(cwd, 'index.html');
  if (fs.existsSync(indexHtml)) {
    let html = fs.readFileSync(indexHtml, 'utf8');
    // Replace script src to point to built bundle
    html = html.replace(
      /<script type="module" src="[^"]*"><\/script>/,
      '<script type="module" src="/js/tina4.es.js"></script>'
    );
    // Add server-side state injection point
    html = html.replace(
      '</head>',
      '  <script>window.__TINA4_STATE__ = {{ initialState | json_encode | raw }};</script>\n</head>'
    );

    const templatesDir = path.join(cwd, 'src', 'templates');
    fs.mkdirSync(templatesDir, { recursive: true });
    fs.writeFileSync(path.join(templatesDir, 'index.twig'), html);
    console.log(`  ${c.green('✓')} Generated src/templates/index.twig`);
  }

  // For Python, generate a catch-all route
  if (target === 'python') {
    const routesDir = path.join(cwd, 'src', 'routes');
    fs.mkdirSync(routesDir, { recursive: true });
    const catchAll = path.join(routesDir, 'spa.py');
    // Atomic exclusive create — `wx` fails if the file already exists, so there is
    // no check-then-write window (TOCTOU) between an existsSync test and the write.
    try {
      fs.writeFileSync(catchAll, `from tina4_python import get
from tina4_python.Template import Template

@get("/{path:path}")
async def spa_catchall(path, request, response):
    """Catch-all for SPA client-side routing"""
    return response(Template.render_twig_template("index.twig", {"request": request}))
`, { flag: 'wx' });
      console.log(`  ${c.green('✓')} Generated src/routes/spa.py (catch-all)`);
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }

  // For PHP, remind about .env
  if (target === 'php') {
    console.log(`\n  ${c.yellow('Reminder:')} Add to your .env:`);
    console.log(`    TINA4_APP_DOCUMENT_ROOT=src/public`);
    console.log(`    TINA4_APP_INDEX=../templates/index.twig`);
  }

  console.log(`\n${c.green('✓')} Build complete for tina4-${target}\n`);
}

// ── Help ────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
${c.bold('tina4js')} — Under-4KB core, reactive framework

${c.bold('Usage:')}
  tina4js create <name>               Create a new project
  tina4js create <name> --pwa         Create with PWA support
  tina4js create <name> --css         Create with tina4-css framework
  tina4js create <name> --pwa --css   Create with both
  tina4js generate page <name>        Scaffold a reactive page
  tina4js generate page <name> --api <url>
  tina4js generate component <name>   Scaffold a Web Component
  tina4js dev                         Start dev server
  tina4js build                       Production build → dist/
  tina4js build --target php          Build for tina4-php
  tina4js build --target python       Build for tina4-python

${c.bold('Examples:')}
  ${c.dim('$')} tina4 init js my-app
  ${c.dim('$')} cd my-app && tina4 serve
  ${c.dim('$')} tina4 generate page products --api /api/products
  ${c.dim('$')} tina4 generate component product-card

${c.dim('Use the unified tina4 client for normal project creation and startup.')}
${c.dim('The tina4js package commands are fallbacks when that client is unavailable.')}
`);
}

// ── TINA4.md Content ────────────────────────────────────────────────

function getTina4ContextMd() {
  return `# Tina4-JS Framework Context

> This file helps AI coding tools (Claude Code, Cursor, Copilot) generate correct tina4-js code.

## Quick Reference

| Concept | Code |
|---------|------|
| State | \`const x = signal(value)\` — read/write via \`.value\` |
| Derived | \`const d = computed(() => x.value * 2)\` — read-only, auto-tracks |
| Effect | \`effect(() => { /* runs when signals change */ })\` |
| Render | \`\` html\`<div>\${signal}</div>\` \`\` — returns real DOM nodes |
| Component | \`\` class X extends Tina4Element { render() { return html\`...\`; } } \`\` |
| Route | \`\` route('/path', (params) => html\`...\`) \`\` |
| Navigate | \`navigate('/path')\` |
| API | \`await api.get('/path')\`, \`.post\`, \`.put\`, \`.patch\`, \`.delete\` |
| PWA | \`pwa.register({ name, themeColor, cacheStrategy })\` |

## File Conventions

- Components: \`src/components/kebab-case.ts\`
- Routes: \`src/routes/index.ts\` - the barrel that imports each route/feature module
- Pages: \`src/pages/kebab-case.ts\`
- Static files: \`src/public/\`
- Styles: \`src/public/css/\`

**Wiring routes + components.** \`route()\` appends to the router table and
\`customElements.define()\` runs at module scope, so importing a file *is* registering what
it declares. The build runs on esbuild (no Vite), which has no \`import.meta.glob\`, so keep
a small hand-written barrel - one \`import './feature'\` per module, catch-all last:

\`\`\`ts
// src/main.ts
import 'tina4js/debug';            // dev overlay (Ctrl+Shift+D); inert in prod
import { router } from 'tina4js';
import './routes/index';           // the barrel runs every route(...) call

router.start({ target: '#root', mode: 'history' });
\`\`\`

\`\`\`ts
// src/routes/index.ts
import { route, html } from 'tina4js';
import './home';                   // each feature module registers its own routes
import './about';

route('*', () => html\`<h1>404</h1>\`);   // catch-all LAST, so a real route always wins
\`\`\`

Import order is explicit, which is the point: the router takes the first matching pattern,
so listing \`route('*', ...)\` last keeps a \`404\` from shadowing real routes.

## Rules

1. In code, read and write signals with \`.value\`. In a template, bind the signal itself
   (\`\${count}\`) or a function (\`\${() => count.value * 2}\`): \`\${count.value}\` renders once
   and never updates. The same goes for attributes: \`class=\${() => ...}\`
2. Always return \`\` html\`...\` \`\` from \`render()\` and route handlers
3. Route params use \`{name}\` syntax: \`\` route('/user/{id}', ({ id }) => ...) \`\`
4. Event handlers use \`@\` prefix: \`\` @click=\${handler} \`\`, \`\` @input=\${handler} \`\`
5. Boolean attrs use \`?\` prefix: \`\` ?disabled=\${signal} \`\`
6. API calls are async/await
7. Components extend \`Tina4Element\` and must call \`customElements.define()\`
8. Use \`static props = { name: String }\` for component attributes
9. Use \`\` static styles = \`css\` \`\` for scoped styles (Shadow DOM)
10. Use \`static shadow = false\` for light DOM components
11. Wire folders with a hand-written barrel (one \`import './feature'\` per module in
    \`src/routes/index.ts\`); \`route('*', ...)\` goes last so a real route always wins
12. Keep signal reads in the template's \`\${}\` holes, not in \`render()\`'s body. A \`.value\` read
    there re-renders the whole component, and swapping it for \`.peek()\` freezes it for good
13. \`npm test\` runs \`tests/**/*.test.ts\` on a real DOM with the real renderer. A test must
    change something (a click, a signal, an attribute) and check the DOM followed

## Signal Patterns

\`\`\`ts
// Create
const count = signal(0);

// Read
count.value; // 0

// Write (triggers DOM updates)
count.value = 5;

// Derived (auto-updates)
const doubled = computed(() => count.value * 2);

// Side effect
effect(() => console.log(count.value));

// Batch multiple updates
batch(() => { a.value = 1; b.value = 2; }); // one notification

// In templates — signals interpolate directly
html\`<span>\${count}</span>\`; // auto-updates when count changes
\`\`\`

## Component Pattern

\`\`\`ts
import { Tina4Element, html, signal } from 'tina4js';

class MyWidget extends Tina4Element {
  static props = { label: String, count: Number, active: Boolean };
  static styles = \`:host { display: block; }\`;

  // Internal state
  expanded = signal(false);

  render() {
    return html\`
      <div>
        <span>\${this.prop('label')}: \${this.prop('count')}</span>
        <button @click=\${() => this.expanded.value = !this.expanded.value}>
          \${() => this.expanded.value ? 'Less' : 'More'}
        </button>
        \${() => this.expanded.value ? html\`<slot></slot>\` : null}
      </div>
    \`;
  }

  onMount() { /* connected to DOM */ }
  onUnmount() { /* removed from DOM */ }
}

customElements.define('my-widget', MyWidget);
\`\`\`

## Router Pattern

\`\`\`ts
import { route, router, navigate, html } from 'tina4js';

route('/', () => html\`<h1>Home</h1>\`);
route('/user/{id}', ({ id }) => html\`<h1>User \${id}</h1>\`);
route('/admin', { guard: () => isLoggedIn() || '/login', handler: () => html\`<h1>Admin</h1>\` });
route('*', () => html\`<h1>404</h1>\`);

router.start({ target: '#root', mode: 'history' }); // use 'hash' only on static hosts without rewrites
navigate('/user/42');
\`\`\`

## API Pattern (tina4-php/python compatible)

\`\`\`ts
import { api } from 'tina4js';

api.configure({ baseUrl: '/api', auth: true });

const users = await api.get('/users');
const user = await api.get('/users/{id}', { id: 42 });
await api.post('/users', { name: 'Andre' });
await api.put('/users/42', { name: 'Updated' });
await api.delete('/users/42');

// Interceptors
api.intercept('request', (config) => { config.headers['X-Custom'] = 'val'; return config; });
api.intercept('response', (res) => { if (res.status === 401) navigate('/login'); return res; });
\`\`\`

## Conditional & List Rendering

\`\`\`ts
// Conditional — use a function that returns html or null
html\`\${() => show.value ? html\`<p>Visible</p>\` : null}\`;

// List — use a function that maps to html templates
html\`<ul>\${() => items.value.map(i => html\`<li>\${i}</li>\`)}</ul>\`;
\`\`\`

## Framework Size

| Module | Gzipped |
|--------|---------|
| Core (signals + html + component) | 3.8 KB |
| Router | +1.4 KB |
| API | +1.1 KB |
| WebSocket | +0.9 KB |
| SSE | +1.6 KB |
| PWA | +1.3 KB |
| Storage (\`persist\`) | +1.6 KB |
| i18n | +1.1 KB |
| Debug overlay (dev only) | +6.9 KB |
| **Everything (script-tag bundle)** | **12.9 KB** |

Core is weighed with every chunk it loads; the other modules are what they add on top of it.
`;
}

// ── Helpers ─────────────────────────────────────────────────────────

// ── Generate ────────────────────────────────────────────────────────
//
// Per-piece scaffolding — the frontend equivalent of `tina4python generate
// model/route`. Emits CORRECT tina4-js by construction (the reactivity patterns
// AI gets wrong are baked in), so a coder scaffolds first and fills only logic.
// These target the NO-BUILD path: plain JS using the global `Tina4` (from
// `dist/tina4js.min.js`), served straight from a tina4 backend's `public/`.

function runGenerate(rest) {
  const kind = rest[0];
  const name = rest[1];
  if (!kind || !name) {
    console.error('Usage: tina4js generate <page|component> <name> [--api /api/x]');
    process.exit(1);
  }
  const apiIdx = rest.indexOf('--api');
  const apiPath = apiIdx !== -1 ? rest[apiIdx + 1] : null;
  const cwd = process.cwd();

  if (kind === 'page') {
    genPage(cwd, name, apiPath);
  } else if (kind === 'component') {
    genComponent(cwd, name);
  } else {
    console.error(`Unknown generate kind: ${kind} (use: page, component)`);
    process.exit(1);
  }
}

/** camelCase → kebab-case; strip a trailing "-page"/"-component". */
function toKebab(s) {
  return s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[_\s]+/g, '-').toLowerCase();
}
function toTitle(s) {
  const k = toKebab(s).replace(/-(page|component)$/, '');
  return k.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** Copy the full IIFE bundle into public/js when it isn't already served — the
 *  no-build page needs `window.Tina4`, and a project may only ship the core. */
function ensureBundle(cwd) {
  const dest = path.join(cwd, 'public', 'js', 'tina4js.min.js');
  const srcAlt = path.join(cwd, 'src', 'public', 'js', 'tina4js.min.js');
  if (fs.existsSync(dest) || fs.existsSync(srcAlt)) return;
  const bundle = path.join(__dirname, '..', 'dist', 'tina4js.min.js');
  if (fs.existsSync(bundle)) {
    // Prefer src/public/js (tina4-python layout) when it exists, else public/js.
    const target = fs.existsSync(path.join(cwd, 'src', 'public', 'js'))
      ? srcAlt : dest;
    writeFile(cwd, path.relative(cwd, target), fs.readFileSync(bundle));
    console.log(`  ${c.green('✓')} Copied tina4js.min.js → ${path.relative(cwd, target)}`);
  }
}

/** Ensure the tina4-css stylesheet is served — the generated markup styles with
 *  its classes (never inline styles), so the page needs it. Every tina4 backend
 *  usually ships it already; copy from tina4-css only as a fallback. */
function ensureCss(cwd) {
  const rel = fs.existsSync(path.join(cwd, 'src', 'public')) ? 'src/public/css' : 'public/css';
  const target = path.join(cwd, rel, 'tina4.min.css');
  if (fs.existsSync(target)) return;
  // tina4-css lives next to tina4-js in the monorepo; try a couple of spots.
  const candidates = [
    path.join(__dirname, '..', '..', 'tina4-css', 'dist', 'tina4.min.css'),
    path.join(__dirname, '..', 'node_modules', 'tina4-css', 'dist', 'tina4.min.css'),
  ];
  const src = candidates.find((p) => fs.existsSync(p));
  if (src) {
    writeFile(cwd, `${rel}/tina4.min.css`, fs.readFileSync(src));
    console.log(`  ${c.green('✓')} Copied tina4.min.css → ${rel}/tina4.min.css`);
  }
}

function publicJsDir(cwd) {
  // tina4-python serves src/public/js; other layouts serve public/js.
  return fs.existsSync(path.join(cwd, 'src', 'public', 'js')) ? 'src/public/js' : 'public/js';
}
function publicDir(cwd) {
  return fs.existsSync(path.join(cwd, 'src', 'public')) ? 'src/public' : 'public';
}

function genPage(cwd, rawName, apiPath) {
  ensureBundle(cwd);
  ensureCss(cwd);
  const kebab = toKebab(rawName).replace(/-page$/, '');
  const title = toTitle(rawName);
  const jsDir = publicJsDir(cwd);
  const pubDir = publicDir(cwd);
  const jsRel = `${jsDir}/${kebab}-page.js`;
  const htmlRel = `${pubDir}/${kebab}.html`;

  const fetchBlock = apiPath
    ? `  async function load() {
    loading.value = true;
    try {
      const data = await api.get('${apiPath}');
      // Tina4 CRUD list endpoints return { records: [...] }; fall back to a bare array.
      rows.value = Array.isArray(data) ? data : (data && data.records) || [];
      error.value = null;
    } catch (e) {
      error.value = (e && e.message) || String(e);
    } finally {
      loading.value = false;
    }
  }`
    : `  function load() {
    // No --api given: seed with static rows. Replace with api.get('/api/...').
    rows.value = [{ id: 1, name: 'First' }, { id: 2, name: 'Second' }];
    loading.value = false;
  }`;

  const js = `// ${kebab}-page.js — generated by \`tina4js generate page\`.
// A reactive tina4-js page, no build step: uses the global \`Tina4\` from
// /js/tina4js.min.js. Signal reads stay inside \${} holes so only the list
// updates — the whole page is never torn down.
(function () {
  const { signal, html, api } = Tina4;

  const rows = signal([]);
  const loading = signal(true);
  const error = signal(null);

${fetchBlock}

  // Styling is tina4-css classes only — never inline styles.
  function ${kebab}Page() {
    load();
    return html\`
      <div class="container">
        <div class="card">
          <div class="card-body">
            <h1>${title}</h1>
            \${() => loading.value ? html\`<p class="text-muted">Loading…</p>\` : null}
            \${() => error.value ? html\`<div class="alert alert-danger">\${error.value}</div>\` : null}
            \${() => !loading.value && rows.value.length === 0 ? html\`<p class="text-muted">No rows yet.</p>\` : null}
            \${() => rows.value.length ? html\`
              <table class="table table-striped">
                <tbody>
                  \${rows.value.map((row) => html\`
                    <tr><td>\${row.name != null ? row.name : JSON.stringify(row)}</td></tr>
                  \`)}
                </tbody>
              </table>
            \` : null}
            <button class="btn btn-primary" @click=\${load}>Refresh</button>
          </div>
        </div>
      </div>
    \`;
  }

  document.getElementById('root').appendChild(${kebab}Page());
})();
`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <link rel="stylesheet" href="/css/tina4.min.css">
</head>
<body>
  <div id="root"></div>
  <script src="/js/tina4js.min.js"></script>
  <script src="/js/${kebab}-page.js"></script>
</body>
</html>
`;

  writeFile(cwd, jsRel, js);
  writeFile(cwd, htmlRel, html);
  console.log(`  ${c.green('✓')} ${jsRel}`);
  console.log(`  ${c.green('✓')} ${htmlRel}`);
  console.log(`\n  Serve it: open ${c.cyan('/' + kebab + '.html')} on your running app.`);
}

function genComponent(cwd, rawName) {
  ensureBundle(cwd);
  const kebab = toKebab(rawName).replace(/-component$/, '');
  const tag = kebab.includes('-') ? kebab : `x-${kebab}`; // custom elements need a hyphen
  const className = toTitle(rawName).replace(/ /g, '');
  const jsDir = publicJsDir(cwd);
  const jsRel = `${jsDir}/components/${kebab}.js`;

  const js = `// ${kebab}.js — generated by \`tina4js generate component\`.
// A tina4-js Web Component (Tina4Element), no build step: global \`Tina4\`.
// RULE: read signals inside the template \${} holes, NOT in render()'s body,
// or the whole component re-renders and loses input focus.
(function () {
  const { Tina4Element, signal, html } = Tina4;

  class ${className} extends Tina4Element {
    static props = { label: String };
    static styles = \`
      :host { display: block; }
      button { padding: 8px 16px; cursor: pointer; }
    \`;

    count = signal(0);

    render() {
      return html\`
        <div>
          <p>\${() => this.prop('label').value || '${toTitle(rawName)}'}: \${this.count}</p>
          <button @click=\${() => this.count.value++}>Add</button>
          <button @click=\${() => this.emit('changed', { detail: this.count.value })}>Save</button>
        </div>
      \`;
    }
  }

  customElements.define('${tag}', ${className});
})();
// Usage: <script src="/js/tina4js.min.js"></script>
//        <script src="/js/components/${kebab}.js"></script>
//        <${tag} label="Clicks"></${tag}>
`;

  writeFile(cwd, jsRel, js);
  console.log(`  ${c.green('✓')} ${jsRel}`);
  console.log(`\n  Use it: ${c.cyan('<' + tag + ' label="…"></' + tag + '>')}`);
}

function writeFile(dir, filePath, content) {
  const full = path.join(dir, filePath);
  const parent = path.dirname(full);
  if (!fs.existsSync(parent)) {
    fs.mkdirSync(parent, { recursive: true });
  }
  fs.writeFileSync(full, content);
}
