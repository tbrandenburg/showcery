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
- The test host uses the official AppBridge and real stdio MCP results, not a
  certified external host. Other browsers/host environments are untested.
- Do not use any credentials or private data in this PoC. No multi-tenant,
  shared-host, remote-host or production security claim.

A host that cannot demonstrate the required network and privilege isolation is
NO-GO. Do not weaken the sandbox or treat a green functional test as a security
certification. Report security problems privately to the maintainer rather
than in a public issue containing exploit details or sensitive information.
