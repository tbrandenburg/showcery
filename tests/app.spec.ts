import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { resourceUri } from "../src/contracts.js";

test("real tool results render distinct SVG and interactive JS via AppBridge", async ({
  page,
}) => {
  const client = new Client({ name: "browser-test", version: "0.1.0" });
  await client.connect(
    new StdioClientTransport({ command: "node", args: ["dist/server.js"] }),
  );
  try {
    const resource = (await client.readResource({ uri: resourceUri }))
      .contents[0];
    if (!resource || !("text" in resource))
      throw new Error("Expected text UI resource");
    const hostScript = await readFile("test-dist/host.js", "utf8");

    const inputs = [
      {
        title: "Diagram",
        html: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="red"/></svg>',
      },
      {
        title: "Counter",
        html: '<button id="inc">Count: 0</button><script>let n = 0; const b = document.getElementById("inc"); b.onclick = () => b.textContent = "Count: " + ++n;</script>',
      },
    ];
    for (const input of inputs) {
      const result = await client.callTool({
        name: "visualize",
        arguments: input,
      });
      expect(result.isError).not.toBe(true);
      const payload = JSON.stringify({
        resource: resource.text,
        input,
        result,
      }).replaceAll("<", "\\u003c");
      await page.route("https://showcery.test/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><iframe id="app" sandbox="allow-scripts" style="width: 800px;height: 500px"></iframe><script type="application/json" id="payload">${payload}</script><script type="module" src="/host.js"></script>`,
        }),
      );
      await page.route("https://showcery.test/host.js", (route) =>
        route.fulfill({ contentType: "text/javascript", body: hostScript }),
      );
      await page.goto("https://showcery.test/");
      const app = page.frameLocator("#app");
      await expect(app.getByRole("status")).toHaveText(input.title);
      await expect(app.locator("#visualization")).toHaveAttribute(
        "sandbox",
        "allow-scripts",
      );
      const widget = app.frameLocator("#visualization");
      if (input.title === "Diagram") {
        await expect(widget.locator("circle")).toBeVisible();
      } else {
        const button = widget.getByRole("button", { name: "Count: 0" });
        await button.click();
        await expect(
          widget.getByRole("button", { name: "Count: 1" }),
        ).toBeVisible();
      }
      await page.unrouteAll();
    }
  } finally {
    await client.close();
  }
});
