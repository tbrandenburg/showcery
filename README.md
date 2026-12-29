# Showcery

Don't just tell. Show.

A standalone, model-independent MCP App for agent-generated interactive HTML,
CSS and JavaScript. One tool (`visualize`), one static viewer, no secondary
model, framework, or database.

**Status: experimental developer preview (`0.1.0-alpha.1` candidate).** The
approved alpha scope is disconnected Linux evaluation with synthetic data only.
This is not a production sandbox or a claim of safe use in ordinary MCP Apps
hosts. See [SECURITY.md](SECURITY.md) for the known failures and limitations.
A GitHub prerelease requires final maintainer approval; npm publication and
real-agent use remain blocked.

## Development

Requires Bun 1.5.0 and Node.js 22.13+. Run the development checks only in
a disposable, uncredentialed test environment with synthetic data.

```sh
bun install --frozen-lockfile
bunx playwright install chromium
bun run check
```

The ordinary check intentionally retains the known WebRTC isolation failure
in the unmitigated browser matrix. Do not interpret functional checks as a
security pass. See the offline visual experiment below for the supported alpha
evaluation path.

For developers inspecting the MCP contract, `bun run build` produces the
stdio entry point `node /absolute/path/to/showcery/dist/server.js`. No HTTP
server is started. The package is private and is not published on npm.
Do not connect it to a credentialed agent or a normal networked chat host.

The tool takes a title (1–120 characters) and self-contained HTML (up to 64 KiB
UTF-8). Inline SVG, CSS and JavaScript are supported; external assets and
privileged callbacks are not. Text-only hosts receive a short fallback;
the agent should explain the visualization in plain text where useful.

The static resource is `ui://showcery/visualize.html`. Each tool result carries
the dynamic content; the viewer creates an isolated nested iframe. The server
does not execute generated scripts. No partial tool inputs are rendered.

The browser test uses the official AppBridge against a real built resource and
tool results fetched over stdio. It is not a full external-host compatibility
claim. Initial widget height is fixed with internal scrolling; complete
sandbox and host acceptance is tracked in #2, real-agent usefulness in #3.

The browser type-check includes Node declarations only because the current MCP
client's published types refer to `Buffer`. Lint rules prohibit Node imports
and globals in browser/shared code; declaration checking remains enabled.

## Isolation acceptance (issue #2)

`bun run check` runs a real stdio client and Chromium AppBridge test host with
a controlled loopback HTTP canary. Tests include independent widgets, partial
and stale results, cancellation, teardown, theme and width changes, parent
DOM/storage access, forged host messages, forms, external asset/network requests,
popup/download attempts and frame navigation. A separate local UDP/STUN probe
requires a positive control before interpreting a zero-packet result; SKIP
means inconclusive, not acceptance.

The reference-host CI also runs the existing AppBridge suite with the host-owned
viewer response header `Connection-Allowlist: ()` (set
`SHOWCERY_FIXTURE_ALLOWLIST=1` for the diagnostic). It then exercises the pinned
upstream basic-host with and without the header and records HTTP, STUN UDP,
TURN TCP and preconnect canary observations, plus an unsupported Firefox leg.
The ordinary unmitigated matrix is intentionally retained; a successful
restricted test does not make an unmitigated host safe.

See SECURITY.md for the host policy and residual risks. The alpha release
review requires passing functional, packed-package, disconnected visual and
restricted reference diagnostics, with the default WebRTC failure and all
unverified paths still visible. The restricted reference host is test evidence,
not a supported deployment. Broader security acceptance (#2), real-agent
validation (#3), and downstream integration remain separate decisions.

## Offline visual experiment (issue #3)

The separate `visual-fixtures` CI job runs five handwritten synthetic examples
(chart, calculator, diagram, filterable table, Canvas simulation) through actual
stdio MCP and the official AppBridge fixture in a disconnected Linux network
namespace. It uploads before/after PNGs; the ordinary security matrix is unchanged.
These screenshots and interaction assertions are fixture evidence only, not
model-authorship, real-host, security or human product-value acceptance.

### Evaluate the alpha

Use a disposable Linux workspace without secrets or private data. Install the
pinned dependencies and Chromium before disconnecting. The existing offline
fixture is the supported evaluation path; it exercises the actual stdio tool,
static viewer and interactive UI without a real model or chat integration.

To repeat on Linux where user network namespaces are supported:

```sh
bun run build
bun build tests/host.ts --target=browser --outfile=test-dist/host.js
SHOWCERY_OUTER_NETNS="$(readlink /proc/self/ns/net)" \
  unshare --user --map-root-user --net \
  node node_modules/@playwright/test/cli.js test tests/visual.spec.ts --workers=1
```

The test validates that the namespace differs and exposes only loopback with
no IPv4 routes. If isolation cannot be established, stop; do not run the fixtures
in an ordinary networked host instead. Ordinary `bun run check` skips these five
offline-only cases; the dedicated CI job must execute them. Look for five passing
cases and before/after screenshots in `test-results/`. The real-agent portion
of #3 remains blocked by broader #2 acceptance and explicit maintainer approval.
