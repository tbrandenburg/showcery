#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { resourceUri, visualizeSchema } from "./contracts.js";

const server = new McpServer({ name: "showcery", version: "0.1.0-alpha.1" });

registerAppTool(
  server,
  "visualize",
  {
    title: "Visualize",
    description:
      "Show a useful interactive visualization in chat. Write self-contained HTML with inline CSS and JavaScript, SVG or Canvas. No network, external libraries or host access. Adapt to the host's light or dark theme: prefer transparent backgrounds and CSS system colors, and use prefers-color-scheme for custom palettes. Do not hardcode a single theme. Optionally set initial height (120–900 CSS pixels, default 360). The viewer adjusts to content up to 1440 pixels. Use responsive layouts in normal document flow, avoid viewport-height units for the entire widget and unnecessary internal scroll containers, and let content wrap on narrow screens. Include a plain-text explanation in your response where appropriate. HTML limit: 64 KiB UTF-8.",
    inputSchema: visualizeSchema,
    outputSchema: visualizeSchema,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    _meta: { ui: { resourceUri } },
  },
  (input) => {
    const data = visualizeSchema.parse(input);
    return {
      content: [
        {
          type: "text",
          text: `Visualization: ${data.title}. Interactive view requires an MCP Apps host.`,
        },
      ],
      structuredContent: data,
    };
  },
);

registerAppResource(
  server,
  "Showcery viewer",
  resourceUri,
  { mimeType: RESOURCE_MIME_TYPE },
  async () => ({
    contents: [
      {
        uri: resourceUri,
        mimeType: RESOURCE_MIME_TYPE,
        text: await readFile(new URL("./app.html", import.meta.url), "utf8"),
        _meta: {
          ui: {
            csp: { connectDomains: [], resourceDomains: [], frameDomains: [] },
          },
        },
      },
    ],
  }),
);

await server.connect(new StdioServerTransport());
