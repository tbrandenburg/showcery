# Security

Showcery is an experimental **developer preview**, not a production sandbox
or a general-purpose code execution service. The approved alpha scope is
limited to the existing disconnected Linux visual fixture, with synthetic data
and no credentials or private data. Run in a disposable workspace; stop if
network isolation cannot be established. A GitHub prerelease still requires
final maintainer approval. npm publication, real-agent use and broader or
multi-user deployment are not approved.

## Threat model

| Boundary                     | Threat                                                                                | Control                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Agent → Node server          | Malformed input, oversized HTML, code execution                                       | Strict Zod input and result, 64 KiB UTF-8 limit, data only, no execution                             |
| Host → trusted viewer        | Partial, malformed, cancelled, repeated or stale result                               | Official App SDK source checks, validate result, one terminal result per app instance                |
| Viewer → generated document  | DOM, cookies, storage, privileged browser APIs                                        | Opaque-origin nested iframe, only scripts allowed, explicit sensitive permissions denied             |
| Generated document → host    | Forged model/tool requests, context mutation, link requests, unrelated widget changes | Only bounded, resize-only child messages; SDK transport must validate exact frame source                    |
| Generated document → network | Requests, external assets, forms, nested frames, and navigation                       | Restrictive CSP on trusted outer viewer, inherited by srcdoc and restated in child; no domain grants |
| Host → local runtime         | Incorrect sandbox/CSP, credential exposure, untrusted host                            | Host must enforce MCP Apps transport, isolation and policy; do not install on uncertified hosts      |

The Node process does not execute generated code or read arbitrary files. Its
only UI resource is the built static viewer. The host owns the outer MCP Apps
sandbox; Showcery owns the nested sandbox. The nested iframe may report only
its own requested height (120–1440 CSS pixels). The viewer checks the exact
source window, opaque origin, strict message shape and bounds, coalesces updates,
and never forwards child messages to the host. This is a layout hint, not trusted
content or a resource-exhaustion control. The nested iframe may report only its own requested height (120–1440 CSS pixels). The viewer checks the exact source window, opaque origin, strict message shape and bounds, coalesces updates, and never forwards child messages to the host. This is a layout hint, not trusted content or a resource-exhaustion control. The same constant UI resource may
be used by many independent tool executions.

## Host network requirement

The supported alpha evaluation runs the existing official AppBridge fixture
and built stdio server inside a disconnected Linux network namespace. The
fixture checks the namespace identity, loopback-only interfaces and absence
of IPv4 routes. This is a bounded test configuration, not a general isolation
or cross-platform guarantee.

For future networked host use, a host must apply an effective connection
policy before delivering generated content. For Chromium runtimes supporting
the policy, the candidate tested in CI is `Connection-Allowlist: ()` as an
HTTP response header on the host-controlled sandbox document (not on the parent application, nor in widget markup). Keep
the existing CSP and sandbox intact. The policy scopes direct connections from
the guest; the host and its authorized MCP transport remain available.

The reference-host CI uses a pinned upstream basic-host with this one test-only
response change. A second mode runs the existing AppBridge fixture using a real
viewer response with the header, not a header on the host page. The unmitigated
fixture remains a negative security test and is NO-GO when egress is observed.
Browsers that ignore the header are not supported for this requirement. Hosts
must withhold generated content when enforcement cannot be established; a
header alone or a user-agent string is not proof of enforcement.

## Residual risks / acceptance gate

- Initial browser tests showed that an inner iframe CSP alone is insufficient
  for self-navigation. The outer viewer policy now denies network frame sources
  while allowing srcdoc in tested Chromium. This is browser-specific evidence.
- CSP is not a universal network firewall. WebRTC and speculative/DNS requests
  need separate verification. The local browser did not recognize the proposed
  `webrtc 'block'` CSP directive; without a successful positive-control STUN
  probe, a zero-packet result is inconclusive. The CI probe skips if a positive
  control cannot be established. A failed or skipped required security check
  blocks broader use. Keep the default WebRTC check unchanged; its observed
  failure remains a FAIL, not waived or converted to PASS by the alpha decision.
- Arbitrary inline scripts can consume CPU/memory, hang a renderer or generate
  misleading UI. No claim is made of resource-exhaustion prevention.
- The test host uses the official AppBridge and real stdio MCP results. The
  upstream basic-host is a disposable reference experiment, not a certified
  external host. DNS/speculation, WebTransport, IPv6 and platform differences
  require separate evidence; the TURN TCP probe measures connections, not a
  full relay. Preconnect is inconclusive (no positive control). Firefox ignored
  the restriction in the HTTP probe and is unsupported. Actual downstream host
  enforcement and fail-closed behavior remain unverified.
- Do not use any credentials or private data in this PoC. No multi-tenant,
  shared-host, remote-host or production security claim.

The alpha is not approved for ordinary networked chat hosts. A host that
cannot demonstrate the required network and privilege isolation is NO-GO for
broader use. The alpha exceptions are limited to disconnected synthetic
fixtures, not an acceptance of arbitrary hosts or an authorization for a
credentialed real-agent experiment. Do not weaken the sandbox or treat a green
functional test as a security certification. Report security problems privately to the maintainer rather
than in a public issue containing exploit details or sensitive information.
