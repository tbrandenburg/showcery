import { readFile, readlink } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { resourceUri } from "../src/contracts.js";
import { visualFixtures } from "./visual-fixtures.js";

// This suite must be explicitly launched in a disconnected Linux network
// namespace. It is not part of ordinary browser security acceptance.
const outerNamespace = process.env["SHOWCERY_OUTER_NETNS"];
test.skip(!outerNamespace, "Run the isolated visual fixture job");

test.beforeAll(async () => {
  expect(await readlink("/proc/self/ns/net")).not.toBe(outerNamespace);
  const devices = await readFile("/proc/net/dev", "utf8");
  const interfaces = devices
    .split("\n")
    .slice(2)
    .flatMap((line) => {
      const name = line.split(":")[0]?.trim();
      return name ? [name] : [];
    });
  expect(interfaces).toEqual(["lo"]);
  expect(
    (await readFile("/proc/net/route", "utf8")).trim().split("\n"),
  ).toHaveLength(1);
});

test.use({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 1 });

for (const fixture of visualFixtures) {
  test(fixture.title, async ({ page }, testInfo) => {
    const client = new Client({
      name: "offline-visual-fixture",
      version: "0.1.0",
    });
    await client.connect(
      new StdioClientTransport({ command: "node", args: ["dist/server.js"] }),
    );
    try {
      const resource = (await client.readResource({ uri: resourceUri }))
        .contents[0];
      if (!resource || !("text" in resource))
        throw new Error("Missing app resource");
      const input = {
        title: fixture.title,
        html: fixture.html,
        ...(fixture.height === undefined ? {} : { height: fixture.height }),
      };
      const result = await client.callTool({
        name: "visualize",
        arguments: input,
      });
      expect(result.isError).not.toBe(true);
      const payload = JSON.stringify({
        resource: resource.text,
        calls: [{ input, result }],
      }).replaceAll("<", "\\u003c");
      const buttons = ["deliver", "replay", "cancel", "dispose", "theme"]
        .map((name) => `<button id="${name}-0" disabled>${name}</button>`)
        .join("");
      // Same official AppBridge host fixture as the HTTP security suite, but
      // supplied offline over Playwright's pipe, no loopback server required.
      await page.setContent(
        `<p id="privileged" hidden>0</p><span id="ready-0">waiting</span>${buttons}<iframe id="app-0" ${fixture.height === undefined ? "" : 'data-auto-resize="true"'} sandbox="allow-scripts" style="display:block;width:800px;height:400px;border:0"></iframe><script type="application/json" id="payload">${payload}</script>`,
      );
      await page.addScriptTag({
        type: "module",
        content: await readFile("test-dist/host.js", "utf8"),
      });
      await expect(page.locator("#ready-0")).toHaveText("ready");
      await page.locator("#deliver-0").click();
      const app = page.frameLocator("#app-0");
      const frame = app.frameLocator("#visualization");
      await expect(app.getByRole("status")).toHaveText(fixture.title);
      await expect(frame.locator("main")).toBeVisible();
      const showcase =
        fixture.id === "03-diagram" || fixture.id === "05-simulation";
      const wrapper = page.locator("#app-0");
      const capture = showcase ? wrapper : app.locator("#visualization");
      if (fixture.height !== undefined) {
        const height = fixture.height;
        await expect(app.locator("#visualization")).toHaveCSS(
          "height",
          `${String(height)}px`,
        );
        await expect
          .poll(async () =>
            wrapper.evaluate((element) => element.clientHeight),
          )
          .toBeGreaterThan(height);
        await expect
          .poll(async () =>
            app.locator("html").evaluate(
              (element) => element.scrollHeight <= element.clientHeight,
            ),
          )
          .toBe(true);
      }
      const expectFits = async () => {
        expect(
          await frame.locator("html").evaluate((element) => ({
            horizontal: element.scrollWidth > element.clientWidth,
            vertical: element.scrollHeight > element.clientHeight,
          })),
        ).toEqual({ horizontal: false, vertical: false });
      };
      if (showcase) await expectFits();
      await capture.screenshot({
        path: testInfo.outputPath(`${fixture.id}-before.png`),
      });
      await fixture.exercise(frame);
      if (showcase) await expectFits();
      await capture.screenshot({
        path: testInfo.outputPath(`${fixture.id}-after.png`),
      });
      if (showcase) {
        const width = fixture.height === undefined ? 420 : 374;
        if (fixture.height !== undefined)
          await page.setViewportSize({ width: 390, height: 844 });
        await wrapper.evaluate((element, width) => {
          element.style.width = `${String(width)}px`;
        }, width);
        await expect(app.locator("#visualization")).toHaveCSS(
          "width",
          `${String(width)}px`,
        );
        // Ensure the selected examples fit the narrow viewer.
        await expectFits();
        if (fixture.height !== undefined) {
          await expect
            .poll(async () =>
              app.locator("html").evaluate(
                (element) => element.scrollHeight <= element.clientHeight,
              ),
            )
            .toBe(true);
        }
        await wrapper.screenshot({
          path: testInfo.outputPath(`${fixture.id}-narrow.png`),
        });
      }
      await expect(page.locator("#privileged")).toHaveText("0");
      await page.locator("#dispose-0").click();
      await expect(page.locator("#ready-0")).toHaveText("disposed");
    } finally {
      await client.close();
    }
  });
}
