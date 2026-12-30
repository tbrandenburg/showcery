import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { resourceUri, maxHtmlBytes } from "../src/contracts.js";

await test(
  "real Node stdio discovers one tool and static resource; validates and returns data",
  { timeout: 20_000 },
  async () => {
    const client = new Client({ name: "test", version: "0.1.0" });
    await client.connect(
      new StdioClientTransport({ command: "node", args: ["dist/server.js"] }),
    );
    try {
      assert.equal(client.getServerVersion()?.name, "showcery");
      assert.equal(client.getServerVersion()?.version, "0.1.0-alpha.1");
      assert.ok(client.getServerCapabilities()?.tools);
      assert.ok(client.getServerCapabilities()?.resources);
      const { tools } = await client.listTools();
      assert.equal(tools.length, 1);
      const tool = tools[0];
      assert.ok(tool);
      assert.equal(tool.name, "visualize");
      assert.match(tool.description ?? "", /prefers-color-scheme/);
      assert.equal(tool.inputSchema["additionalProperties"], false);
      assert.deepEqual(tool._meta?.["ui"], { resourceUri });

      const { resources } = await client.listResources();
      assert.deepEqual(
        resources.map((resource) => resource.uri),
        [resourceUri],
      );

      await assert.rejects(
        client.readResource({ uri: "ui://showcery/unknown.html" }),
      );
      const first = await client.readResource({ uri: resourceUri });
      const ui = first.contents[0];
      assert.ok(ui);
      assert.equal(ui.mimeType, RESOURCE_MIME_TYPE);
      assert.ok("text" in ui && ui.text.length > 0);
      assert.equal(first.contents.length, 1);
      assert.deepEqual(ui._meta?.["ui"], {
        csp: { connectDomains: [], resourceDomains: [], frameDomains: [] },
      });

      for (const html of [
        "<svg></svg>",
        "<button>Click</button>",
        "é".repeat(maxHtmlBytes / 2),
      ]) {
        const result = await client.callTool({
          name: "visualize",
          arguments: { title: "Demo", html },
        });
        assert.notEqual(result.isError, true);
        assert.deepEqual(result.structuredContent, { title: "Demo", html });
        assert.deepEqual(result.content, [
          {
            type: "text",
            text: "Visualization: Demo. Interactive view requires an MCP Apps host.",
          },
        ]);
      }
      const sizedInput = { title: "Sized", html: "<p>OK</p>", height: 480 };
      const sizedResult = await client.callTool({
        name: "visualize",
        arguments: sizedInput,
      });
      assert.notEqual(sizedResult.isError, true);
      assert.deepEqual(sizedResult.structuredContent, sizedInput);
      assert.deepEqual(await client.readResource({ uri: resourceUri }), first);

      for (const args of [
        { title: "Demo" },
        { title: "Demo", html: " " },
        { title: "", html: "x" },
        { title: "Demo", html: "x", extra: true },
        { title: "Demo", html: "é".repeat(maxHtmlBytes / 2 + 1) },
        { title: "Demo", html: 123 },
        { title: "Demo", html: "x", height: 901 },
        { title: "Demo", html: "x", height: 120.5 },
      ]) {
        const result = await client.callTool({
          name: "visualize",
          arguments: args,
        });
        assert.equal(result.isError, true);
        assert.equal(result.structuredContent, undefined);
      }
      const recovered = await client.callTool({
        name: "visualize",
        arguments: { title: "Recovered", html: "<p>OK</p>" },
      });
      assert.notEqual(recovered.isError, true);
      assert.deepEqual(recovered.structuredContent, {
        title: "Recovered",
        html: "<p>OK</p>",
      });
    } finally {
      await client.close();
    }
  },
);
