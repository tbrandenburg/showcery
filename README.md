# Showcery

**Turn answers into interfaces.**

Showcery is an open-source, model-independent MCP App for generative UI.
An agent can describe an idea, then illustrate it with interactive HTML, CSS,
SVG, Canvas and JavaScript — right inside an MCP Apps chat.

[Developer preview v0.1.0-alpha.1](https://github.com/tbrandenburg/showcery/releases/tag/v0.1.0-alpha.1) ·
[Try the offline demo](#try-the-developer-preview) ·
[How it works](#how-it-works) ·
[MIT license](LICENSE)

> **Developer preview, not production-ready.** Supported evaluation is limited
> to disconnected Linux fixtures using synthetic data, without credentials.
> Ordinary networked hosts and real-agent use are not approved.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/agentilogue-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/agentilogue-light.png">
  <img alt="An interactive queue capacity simulator embedded between assistant paragraphs in Agentilogue, with a chart, adjustable capacity and a zero-job backlog." src="docs/images/agentilogue-light.png">
</picture>

[Dark screenshot](docs/images/agentilogue-dark.png) ·
[Light screenshot](docs/images/agentilogue-light.png) ·
[Original CI evidence](https://github.com/tbrandenburg/showcery/actions/runs/52561846918)

_Actual screenshots from a credential-free, experimental Agentilogue integration:
the same synthetic widget switches themes without losing its state.
The conversation and widget payload were supplied deterministically; this is
not a supported host deployment or a live model-authored response._

## Why Showcery?

A chat answer can explain what happens when an API becomes overloaded.
An interactive answer can let you change the arrival and service rates and
watch the queue build or drain.

Showcery aims to make that interaction available without requiring an
application-specific component catalog, a secondary renderer model, or
a new UI protocol.

- **Explore:** interactive dependency graphs, simulations and what-if scenarios.
- **Compose:** use ordinary web technologies rather than a fixed widget vocabulary.
- **Stay in context:** a compatible host can embed the result between assistant
  paragraphs rather than opening a separate dashboard.

## How it works

```mermaid
flowchart TD
    A["Agent"] -->|"visualize(title, html, height?)"| B["Showcery MCP server"]
    B -->|"Validated tool result"| C["MCP Apps host"]
    C -->|"Static UI resource + tool result"| D["Trusted Showcery viewer"]
    D -->|"Nested sandbox"| E["Generated HTML · CSS · JS"]
```

One stdio tool. One static UI resource. No server-side execution of generated
code, additional model, database or custom renderer framework.

- **Tool:** `visualize`
- **Input:** `title` (1–120 characters), `html` (up to 64 KiB UTF-8), optional `height` (120–900 CSS pixels)
- **Resource:** `ui://showcery/visualize.html`
- **Rendering:** self-contained inline HTML, CSS, SVG, Canvas and JavaScript
- **Transport:** standard MCP Apps, stdio

The static viewer validates the final tool result and creates a nested opaque
iframe. Generated code has no privileged bridge or intended direct network
access; actual network containment is the host's responsibility. External assets
and privileged callbacks are not supported. Text-only hosts receive a short
fallback. No partial tool inputs are rendered. The model may request an initial
height (default 360 CSS pixels). A resize-only reporter in the opaque widget
measures normal-flow content up to
1440 pixels, and the trusted viewer uses the standard MCP Apps resize
notification to fit the host container. Content beyond the viewer or host
limit remains scrollable. No privileged callbacks are exposed.

## Try the developer preview

The supported alpha evaluation runs the real stdio tool, static viewer and
official MCP Apps AppBridge in a disconnected Linux network namespace.
Use a disposable workspace with no credentials or private data.

Requires Bun 1.5.0, Node.js 22.13+ and Linux user/network namespace support.
Install the pinned dependencies and Chromium before disconnecting:

```sh
git clone --branch v0.1.0-alpha.1 https://github.com/tbrandenburg/showcery.git
cd showcery
bun install --frozen-lockfile
bunx playwright install chromium
bun run build
bun build tests/host.ts --target=browser --outfile=test-dist/host.js
```

Run the offline fixture:

```sh
SHOWCERY_OUTER_NETNS="$(readlink /proc/self/ns/net)" \
  unshare --user --map-root-user --net \
  node node_modules/@playwright/test/cli.js test tests/visual.spec.ts --workers=1
```

The fixture verifies that the namespace is different, loopback-only and has no
IPv4 routes. If isolation cannot be established, stop. Do not substitute an
ordinary networked host. Expect five passing synthetic fixtures and before/after
screenshots in `test-results/` (chart, calculator, diagram, filterable table,
Canvas simulation).

For contract inspection, the build produces the entry point
`node /absolute/path/to/showcery/dist/server.js`. It starts no HTTP server.
The package is private and is not published to npm. Do not connect it to a
credentialed agent or normal networked chat host.

## What has been proven?

- Real stdio contracts, strict validation, packaged smoke checks and interactive
  disconnected visual fixtures.
- Inline tool-result rendering in an experimental Agentilogue chat, using the
  stock assistant-ui renderer and Codex App Server without model credentials.
- Host theme propagation in both directions, preserving the nested widget state,
  in the [theme experiment](https://github.com/tbrandenburg/showcery/actions/runs/52561846918).
- Controlled restricted Chromium diagnostics with a host-response
  `Connection-Allowlist: ()` header; the tested STUN and TURN connection
  canaries dropped to zero.

**What has not been proven:** actual production host enforcement, safe use in
ordinary networked chats, unsupported-browser fail-closed behavior, broader
network isolation, real model authorship or real-world product value. The
ordinary unmitigated CI matrix remains red because WebRTC egress was observed.
Firefox ignored the connection restriction; DNS, WebTransport and IPv6 remain
unverified, and preconnect is inconclusive.

See [Security and limitations](SECURITY.md), [isolation acceptance](https://github.com/tbrandenburg/showcery/issues/2)
and [real-world PoC](https://github.com/tbrandenburg/showcery/issues/3).
The diagnostics do not waive those gates.

## Development

In a disposable, uncredentialed test environment, run:

```sh
bun install --frozen-lockfile
bunx playwright install chromium
bun run check
```

This checks formatting, strict typing, lint, build, real stdio contracts and
browser behavior. The ordinary networked fixture intentionally retains its
WebRTC failure; the checks must not be interpreted as a full security pass.
The CI reference-host diagnostic exercises the restricted fixture and upstream
MCP Apps basic host (`SHOWCERY_FIXTURE_ALLOWLIST=1` for the diagnostic).
Only the disconnected visual job executes the five offline cases. Browser
declaration checking remains enabled; lint prevents Node imports and globals
in browser/shared code.

See [engineering rules](AGENTS.md). Bug reports and contributions are welcome
within the experimental scope. Report security issues privately as described
in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).
