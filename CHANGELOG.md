# Changelog

## Unreleased

### Added
- **New projects get a working `npm test` on a real DOM.** `tina4js create` writes
  `tests/support/setup.mjs` (happy-dom on the Node globals, plus an esbuild TypeScript
  loader) and two tests that change something and check the DOM followed: the home
  counter follows its clicks, and `<app-header>` follows its `title` attribute. The
  project gains one dev dependency, `happy-dom`; runtime dependencies stay empty. The
  scaffold used to ship a test setup and lost it in the move to esbuild, which left
  projects writing their own DOM stubs. A stub that renders once makes a frozen binding
  look live, so those suites stayed green while the page was broken. The new tests are
  proven against the framework source in CI, and shown to fail when a binding is frozen.

### Fixed
- **`import 'tina4js/debug'` works in a bundled app.** `package.json` declared
  `"sideEffects": false`, so esbuild (and any bundler that honours the flag) dropped the
  bare import with an "Ignoring this import" warning, and the overlay never loaded in a
  built app, including the `tina4 init js` scaffold, whose `main.ts` starts with that
  line. Only the debug entry is now marked as having side effects; everything else still
  tree-shakes. `tests/side-effects.test.ts` bundles both cases through the package.
- **TINA4.md no longer teaches a binding that freezes.** Rule 1 said "Always use `.value`
  to read/write signals", which is right in code and wrong in a template:
  `${count.value}` renders once. Both the shipped `TINA4.md` and the one `create` writes
  now say to bind the signal or a function, attributes included, and that `peek()` in
  `render()`'s body freezes what it reads.
- **The tina4-js skill stops forbidding code that works.** It said static text next to a
  `${...}` in an attribute is dropped, so `class="card ${...}"` was wrong. The binder
  keeps the static text and re-binds on change (`tests/xss-hardening.test.ts` A1). The
  skill now documents the URL filter (`javascript:`, `vbscript:` and non-image `data:`
  values are written as `""`), that a route handler's plain string renders as text with
  `rawHtml()` as the opt-in, the `push` and `ai` modules, and `push.subscribe()` in place
  of the raw `pushManager` call (tina4-documentation#186).
- **The shipped `TINA4.md` no longer documents `import.meta.glob`.** The esbuild build
  doesn't support it; the file now shows the `src/routes/index.ts` barrel the scaffold
  uses.
- **The tina4-js skill** says the same, explains how to test against a real DOM, and
  its version header reads 1.7.7 (it said 1.5.2).
- **The size gate measures what a browser loads, and the size claims match it.** Since
  the move to esbuild code splitting, every `dist/*.es.js` entry is a small stub that
  imports its chunks, and the gate weighed only the stub (core "weighed" 0.18 KB), so no
  budget could fail. It now sums the gzip of the entry and every chunk it loads. Measured
  that way, core is 3.8 KB, not 1.5 KB, and the script-tag bundle is 12.9 KB, not
  10.3 KB. Budgets are the 1.7.7 size plus about 15%: core 4.5, router 3, api 1.5,
  pwa 2, ws 2, sse 3, ai 3.5, storage 3, i18n 2.5, rtc 5, push 1, and 15 KB for the
  bundle. The readme, TINA4.md, CLAUDE.md, the skill, the scaffold, the examples and
  the package description now give these figures: "Under-4KB core" in place of
  "1.5KB" and "Sub-3KB".
- Development only: the test setup keeps Node's `console`. Copying happy-dom's silenced
  every `console.log` in the suite, including the bundle sizes `npm run test:size` prints.

## 1.7.6

### Fixed
- **`tina4js dev` serves `index.html` for history-mode routes.** Reloading a deep link
  such as `/products/7` answered 404, because the dev server only served files that
  exist. A path that is not a file now gets the app's `index.html`, and `tina4 serve`
  for a tina4-js project delegates to the same server, so one fix covers both. One
  side effect: a missing asset such as `/missing.js` is answered with `index.html`
  (200) rather than a 404, because esbuild's fallback cannot filter by extension. (#43, #44)
- New projects from `tina4js create` depend on `tina4js ^1.7.6`, so their `tina4js dev`
  picks up this fix.

### Changed
- npm releases are published through npm trusted publishing (OpenID Connect from the
  `release` environment) with signed provenance; no long-lived npm token is used.
- The tina4-js skill ships to every agent folder, including `.agents` for Hermes and
  DeepSeek, and the AI rule files point at `CLAUDE.md` for the full API. (#40, #41, #42)
- `llms.txt` follows the llmstxt.org format and is checked in CI. (#39)
- Development only: happy-dom 21.0.4 clears a high-severity advisory in the test
  toolchain; runtime dependencies remain empty. (#38)

## 1.7.5

### Changed
- **App build moved off Vite to esbuild.** `tina4js create` now scaffolds an esbuild
  project (matching the examples), and `tina4js dev` / `tina4js build` /
  `tina4js build --target php|python` run on esbuild - the same engine the library
  already builds with (scripts/build.mjs). New projects no longer pull Vite 5.4 or its
  advisories: the scaffold ships no `vite.config.ts`, no `vite-env.d.ts`, and no
  `vite`/`vitest` devDependencies. Routes are wired with a hand-written barrel (esbuild
  has no `import.meta.glob`) and `import.meta.env.DEV` is gone. `esbuild` moved to
  dependencies so a project's `tina4js dev/build` resolves it. (#33)

## 1.7.4

- fix(router): hash-mode routes now match when reached with a `?query` or
  `#fragment` tail - the router strips the query and fragment before it compares
  the path, so a deep link like `#/users?id=7` resolves to the `/users` route
  instead of falling through. The IIFE bundle is rebuilt with the canonical
  `build:iife` (esbuild, es2021).

## 1.7.3

- Remove the Vite/Vitest build toolchain from the bundled examples; the framework and its examples now build and test on esbuild + the Node.js test runner alone, clearing the development-dependency advisories.
- Detect template property-binding names with a linear single-pass scan instead of a backtracking regular expression, removing quadratic worst-case matching on long inputs.
- Parse router query parameters with `URLSearchParams`, removing the dynamic property write on user-controlled keys.
- Create the scaffolded SPA catch-all route with an atomic exclusive write, removing a check-then-write race in the CLI.
- Runtime dependencies remain empty.

## 1.7.2

- Adopt MPL-2.0 with Code Infinity commercial licensing available separately. Earlier releases retain their original licences.

- Harden HTML bindings, URL handling and realtime rendering against untrusted input.
- Limit authentication-token attachment to the intended request origin.
- Ship the verified generated browser bundle with the source changes.
- Update development test tooling to patched versions; runtime dependencies remain empty.
- Add release checksums, SPDX inventory and build attestations; pin release Actions.

