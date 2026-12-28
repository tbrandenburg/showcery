# Security

Showcery is an experimental **trusted-local development PoC**, not a production sandbox or a general-purpose code execution service. Do not give it secrets or private data.

The Node server validates bounded input and returns data; it does not execute generated code. The static trusted viewer validates the result and places it inside a nested opaque-origin iframe with only scripts enabled, a restrictive initial CSP and no privileged bridge. The host must enforce its own MCP Apps isolation. The viewer grants no external network or resource permissions.

Browser navigation, resource consumption and host-specific CSP enforcement are residual concerns. The initial CSP is not proof of complete network isolation. Issue #2 is the adversarial acceptance gate; do not use Showcery in real-world sessions until that gate is explicitly approved. Never relax host security policy for Showcery.

Report security problems privately to the maintainer, not in a public issue containing exploit details or sensitive information.
