# Showcery engineering rules

- KISS and YAGNI. One package, one MCP tool and one static UI resource.
- Use the official MCP and MCP Apps SDKs. No custom protocol or app framework.
- Strict TypeScript; no any, unchecked casts, non-null assertions or suppressed diagnostics. Infer types from validated Zod schemas at trust boundaries.
- Keep browser and Node environments separate; do not run generated code on the server or expose host APIs to it.
- Treat generated markup and messages as untrusted. Do not relax sandboxing to make a demonstration work.
- Add behavior tests for changes. Run `bun run check` before review. No claims beyond demonstrated evidence.
- No npm publishing or broader use until maintainer acceptance.
