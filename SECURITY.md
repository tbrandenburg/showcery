# Security

Showcery is an experimental **trusted-local development PoC**, not a production
sandbox or a general-purpose code execution service. Do not give it secrets or
private data. Real-agent use, publication and multi-user use remain blocked
until issue #2 is explicitly accepted.

## Threat model

| Boundary                     | Threat                                                                                | Control                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Agent → Node server          | Malformed input, oversized HTML, code execution                                       | Strict Zod input and result, 64 KiB UTF-8 limit, data only, no execution                             |
| Host → trusted viewer        | Partial, malformed, cancelled, repeated or stale result                               | Official App SDK source checks, validate result, one terminal result per app instance                |
| Viewer → generated document  | DOM, cookies, storage, privileged browser APIs                                        | Opaque-origin nested iframe, only scripts allowed, explicit sensitive permissions denied             |
| Generated document → host    | Forged model/tool requests, context mutation, link requests, unrelated widget changes | No generated-code bridge; SDK transport must validate exact frame source                             |
| Generated document → network | Requests, external assets, forms, nested frames, and navigation                       | Restrictive CSP on trusted outer viewer, inherited by srcdoc and restated in child; no domain grants |
| Host → local runtime         | Incorrect sandbox/CSP, credential exposure, untrusted host                            | Host must enforce MCP Apps transport, isolation and policy; do not install on uncertified hosts      |

The Node process does not execute generated code or read arbitrary files. Its
only UI resource is the built static viewer. The host owns the outer MCP Apps
sandbox; Showcery owns the nested sandbox. The same constant UI resource may
be used by many independent tool executions.

## Host network requirement

A host must apply an effective connection policy before delivering generated
content. For supported Chromium 152+ runtimes, the candidate tested in CI is
the HTTP response header `Connection-Allowlist: ()` on the host-controlled
sandbox document (not on the parent application, nor in widget markup). Keep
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
  blocks broader use.
- Arbitrary inline scripts can consume CPU/memory, hang a renderer or generate
  misleading UI. No claim is made of resource-exhaustion prevention.
- The test host uses the official AppBridge and real stdio MCP results. The
  upstream basic-host is a disposable reference experiment, not a certified
  external host. DNS/speculation, WebTransport, IPv6 and platform differences
  require separate evidence; the TURN TCP probe measures connections, not a
  full relay. Firefox is checked as an unsupported negative control, not a
  compatibility promise.
- Do not use any credentials or private data in this PoC. No multi-tenant,
  shared-host, remote-host or production security claim.

A host that cannot demonstrate the required network and privilege isolation is
NO-GO. Do not weaken the sandbox or treat a green functional test as a security
certification. Report security problems privately to the maintainer rather
than in a public issue containing exploit details or sensitive information.
