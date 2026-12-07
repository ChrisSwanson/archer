# Dependency advisories

This file holds the remediation time frames and one dated decision per advisory.

## Policy

Scope: every runtime and build dependency, meaning anything that can change the bytes Archer ships
(the `ts/dist` bundle, the page in `ui/dist`, the package). Test-only tools are dev-only.

| Severity (npm audit) | Where | Decide and fix within |
|---|---|---|
| critical | shipped code | 7 days |
| high | shipped code | 30 days |
| moderate, low, or any dev-only | | the next release |

The clock starts when the advisory is published, or when the audit first reports it, whichever is
later. Each advisory gets a dated decision, one of:

- **fixed in X**: the version, and the lockfile commit that brings it in;
- **not reachable because …**: the code path that keeps the vulnerable function out of Archer's
  use, checked against the source at that date, plus the version that will fix it and its due date.

A decision that relies on reachability is checked again whenever the dependency or the code path
changes.

How it is read: CI runs `npm audit --omit=dev`, `npm audit` and `npm audit signatures` as a
reported step that never blocks (the workflow step "npm audit (reported, not blocking)"). An advisory that step reports and this table lacks needs a row within its time frame.
Locally: `npm audit --json`.

## Decisions

Audit of 2026-10-31 (npm 11.19.1, Node 24.22.1; a second audit with npm 10.9.8
and Node 22 gave the same advisory IDs) on v0.8.0's lockfile: 1 critical, 3 high and 2
moderate packages, 12 advisories. After the upgrades below, `npm audit` reports 0 and
`npm audit signatures` verifies.

| Package (was → now) | Advisory | Severity | Shipped? | Decision (2026-10-31) |
|---|---|---|---|---|
| dompurify 3.4.16 → 3.4.17 | GHSA-cg2g-xh64-v4q7 (SAFE_FOR_TEMPLATES bypass in shadow-root content) | critical | in `ts` dependencies; the bundle aliases it to `ts/scripts/dompurify-stub.mjs` | **Fixed in 3.4.17.** It was not reachable before: Mermaid is its only caller, and `ts/src/mermaid/purify-stub.ts` (unbundled) and the bundle's alias replace `sanitize` with an identity. Archer never sanitizes with DOMPurify; labels are validated (`ts/src/mermaid/labels.ts`) and each painter escapes its output. |
| dompurify | GHSA-mrv2-3pqr-j5jr (IN_PLACE hook leaves handlers armed) | high | as above | **Fixed in 3.4.17.** Not reachable before, for the same reason; Archer never uses `IN_PLACE`. |
| dompurify | GHSA-c6gr-qvv4-5v3f (SMIL `attributeName=href` with an XHTML parser) | low | as above | **Fixed in 3.4.17.** Not reachable before, for the same reason. |
| body-parser 2.3.0 → 2.4.0 | GHSA-27r3-jxmh-p828 (DoS through trailing bytes after a compressed body) | high | no: it comes with express, through `@modelcontextprotocol/sdk` | **Fixed in 2.4.0** (lockfile; within express's `^2.2.1`). It was not reachable before: Archer imports only the SDK's stdio server, client, in-memory transport and types (`ts/src/mcp/`), never its express-based HTTP transports, so express is not in the bundle. Archer's own HTTP service parses bodies itself, with byte caps. |
| zod 4.4.3 → 4.6.7 | GHSA-mrhx-c7xc-m3w5 (memory exhaustion validating oversized constrained collections) | high | yes: the SDK validates MCP messages with it, and the page bundles it through `@modelcontextprotocol/ext-apps` | **Fixed in 4.6.7** (lockfile; within the SDK's `^3.25 \|\| ^4.0` and ext-apps' `^3.25.0 \|\| ^4.0.0`). Reachable before only by the MCP client on stdio (the agent host the person started) and by the MCP host frame. |
| vite 8.1.5 → 8.3.5 | GHSA-587h-7wmj-h5pm (launch-editor `existsSync` check bypass, Windows) | high | build tool: builds `ui/dist`, ships nothing of its own | **Fixed in 8.3.5.** Not reachable before: launch-editor runs only under the dev server's open-in-editor endpoint, on Windows; release builds run `vite build` on Linux CI. |
| vite | GHSA-r825-w8mm-5pxw, GHSA-698v-4r3x-3vcv (launch-editor CLI flags; `%` escaping on Windows) | moderate | build tool | **Fixed in 8.3.5.** Dev server only, as above. |
| vite | GHSA-rq7h-c2jc-7f22 (files outside `server.fs.allow`) | moderate | build tool | **Fixed in 8.3.5.** Dev server only; `vite build` serves nothing. |
| vite | GHSA-9jrq-w75r-8gcw (cross-origin script execution through custom middleware) | low | build tool | **Fixed in 8.3.5.** Dev server only, and Archer adds no custom middleware that serves scripts; its dev proxy rewrites Origin only when it equals the dev server's own host (`ui/vite.config.ts`). |
| vitest 4.1.10 → 4.1.12, @vitest/mocker | GHSA-82fw-gwwq-j7x9 (path traversal through a redirect mock) | moderate | dev-only | **Fixed in 4.1.12.** |
| vitest, @vitest/mocker | GHSA-qxg6-89mg-rqv8 (code injection through manual mock registration) | moderate | dev-only | **Fixed in 4.1.12.** |

`scripts/patch-mermaid.mjs` (the root postinstall) patches only Mermaid, which is unchanged at
12.2.0. After the upgrades: both typechecks, the ts and ui vitest suites, the page build, the ts
bundle and the Mermaid-rendering browser tests pass.

Audit of 2026-11-27 (npm 10.9.9, Node 22) on v0.15.4's lockfile: 5 packages, 2 moderate affecting
packages in `ts` dependencies and 3 dev-only (1 high). After the lockfile update below,
`npm audit --omit=dev` reports 0.

| Package (was → now) | Advisory | Severity | Shipped? | Decision (2026-11-27) |
|---|---|---|---|---|
| hono 4.13.13 → 4.13.23 | GHSA-4m76-xfj5-7975, GHSA-h7mg-cq63-vhpq, GHSA-3gg2-335m-rxc6, GHSA-46wx-v44x-9hh2, GHSA-4h7h-rv7c-7m2v (mount and router middleware bypasses, `css` helper injection, `csrf()` and form validator gaps) | moderate; GHSA-3gg2-335m-rxc6 is low | no: it comes through `@modelcontextprotocol/sdk`'s HTTP transports | **Fixed in 4.13.23** (lockfile; within the SDK's range). It was not reachable before: Archer imports only the SDK's stdio server, client, in-memory transport and types (`ts/src/mcp/`), and the shipped `dist/` contains no Hono code (checked in the installed 0.15.3 package). |
| @hono/node-server 2.1.5 → 2.1.11 | GHSA-qv5m-9pm6-hqp3 (unhandled `ECONNRESET` in a WebSocket upgrade), GHSA-jpvv-r467-5p4w (backslash as a path separator) | moderate | no, as above | **Fixed in 2.1.11.** Not reachable before, for the same reason; Archer's own HTTP service does its own routing. |
| vite 5.4.21 (VitePress's own copy; the page's vite is 8.3.8) | GHSA-4w7w-66w2-5vf9, GHSA-9jrq-w75r-8gcw, GHSA-rq7h-c2jc-7f22, GHSA-fx2h-pf6j-xcff and the launch-editor advisories | high | dev-only: the docs site's dev server | **Not reachable in anything shipped because** the docs site is published as static files built by `vitepress build`; these advisories concern Vite's dev server (`npm run docs:dev`), which listens on localhost by default. `docs:preview` does not run Vite: it serves the built static files (sirv). It listens on every network interface and ignores `--host` (checked 2026-11-29), so others on the network can read the built docs while it runs. No fixed VitePress is released (latest 1.6.4; 2.0 is alpha). Revisit when VitePress 2 is stable; until then, do not expose the docs dev server to a network. |
| esbuild 0.21.5 (VitePress's copy), vitepress 1.6.4 | GHSA-67mh-4wv8-2f99 (any website can query the dev server) | moderate | dev-only, as above | **Not reachable because** the advisory is in esbuild's own `serve` server, which neither docs command starts: Vite uses esbuild only to transform and bundle dependencies. npm reports vitepress because it depends on this Vite and esbuild. |

After the update: a clean `npm ci` and `npm ls --all` pass, and the ts MCP and socket tests (283)
pass.

Audit of 2026-12-06 (npm 10.9.9, Node 22.23.5) found two runtime packages with four advisories.
After the updates, `npm ci` and `npm ls --all` pass and `npm audit --omit=dev` reports 0.
Checked the web and MCP page inputs and the service build's esbuild metafile against the output
of `npm --workspace ts run package`. The two HTML files and all 203 service chunk files matched
the inspected builds byte for byte.

| Package (was → now) | Advisory | Severity | Shipped? | Decision (2026-12-06) |
|---|---|---|---|---|
| dompurify 3.4.18 → 3.5.1 | GHSA-hrxw-jjj6-2g2j (`SAFE_FOR_TEMPLATES` bypass) | high | Neither page contains DOMPurify. The packaged Mermaid compiler imports Archer's identity stub. | **Fixed in 3.5.1.** Archer passes no `dompurifyConfig`. Mermaid 12.3's `sanitizeText` defaults to `FORBID_TAGS: ["style"]`. Neither enables `SAFE_FOR_TEMPLATES`. In unbundled Node, Archer pins the instance shared with Mermaid so it can replace `sanitize` and `addHook` before parsing. Archer validates labels and its painters escape them. |
| cross-spawn 7.0.6 → 7.1.2 | GHSA-ghv9-86vm-4v8m (Windows batch-file command injection) | critical | Absent from the packaged CLI, service, workers and pages. Only the third-party notices list it. | **Fixed in 7.1.2.** Both MCP client stdio transports import it to spawn a subprocess. Archer uses server stdio and an in-memory client transport. Its supported hosts are macOS, Linux and WSL. |
| cross-spawn 7.0.6 → 7.1.2 | GHSA-m6qr-m48x-3xhh (Windows argument injection) | high | Same package inspection and transport path. | **Fixed in 7.1.2.** The affected Windows spawning code is absent. |
| cross-spawn 7.0.6 → 7.1.2 | GHSA-w3gc-668g-rf8f (Windows command-name handling) | high | Same package inspection and transport path. | **Fixed in 7.1.2.** The affected code is absent. This advisory includes 7.1.0 in its affected range. |

Both MCP packages request `cross-spawn@^7.0.5`. Eventsource 3.0.7 declares 7.0.6 in its own
`overrides`, outside its runtime dependencies. On a scratch copy of the 0.15.5 manifests and
lockfile, npm 10's `npm update cross-spawn --package-lock-only` selected 7.1.2 without a root
override, so the fix is a lockfile update with no `overrides` entry; a clean `npm ci` keeps 7.1.2.
