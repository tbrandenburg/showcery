import { spawn, type ChildProcess } from "node:child_process";
import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

// An opt-in experiment with the upstream MCP Apps basic-host, not a new
// Showcery host. The scratch checkout adds a conditional response header.
const referenceHost = process.env["SHOWCERY_REFERENCE_HOST"];
test.skip(!referenceHost, "Run the reference-host diagnostic job");

async function ready(url: string): Promise<void> {
  await expect
    .poll(
      async () => {
        try {
          return (await fetch(url)).ok;
        } catch {
          return false;
        }
      },
      { timeout: 15_000 },
    )
    .toBe(true);
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    child.once("exit", () => {
      resolve();
    });
    child.kill("SIGTERM");
  });
}

test("reference host: connection allowlist and real MCP widget", async ({
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  console.log("Chromium", browser.version());
  if (!referenceHost) throw new Error("Missing scratch reference host");
  let address: string | undefined;
  try {
    address = Object.values(networkInterfaces())
      .flatMap((entries) => entries ?? [])
      .find((entry) => entry.family === "IPv4" && !entry.internal)?.address;
  } catch {
    // The local executor may deny interface enumeration. CI must not skip.
  }
  if (process.env["CI"] && !address)
    throw new Error("Missing non-loopback UDP positive-control interface");

  const gateway = spawn(
    join(referenceHost, "node_modules/.bin/supergateway"),
    [
      "--stdio",
      `node "${join(process.cwd(), "dist/server.js")}"`,
      "--outputTransport",
      "streamableHttp",
      "--host",
      "127.0.0.1",
      "--port",
      "3001",
      "--cors",
      "http://127.0.0.1:8080",
      "--healthEndpoint",
      "/healthz",
      "--logLevel",
      "none",
    ],
    { stdio: "inherit" },
  );
  try {
    await ready("http://127.0.0.1:3001/healthz");
    for (const enforced of [false, true]) {
      const mode = enforced ? "restricted" : "control";
      const udp = createSocket("udp4");
      let packets = 0;
      udp.on("message", () => {
        packets++;
      });
      const host = spawn("bun", ["serve.ts"], {
        cwd: referenceHost,
        env: {
          ...process.env,
          SHOWCERY_ALLOWLIST: enforced ? "1" : "0",
          SERVERS: JSON.stringify(["http://127.0.0.1:3001/mcp"]),
        },
        stdio: "inherit",
      });
      const page = await browser.newPage();
      try {
        if (address) {
          await new Promise<void>((resolve, reject) => {
            udp.once("error", reject);
            udp.bind(0, address, resolve);
          });
        }
        await ready("http://127.0.0.1:8080");
        await ready("http://127.0.0.1:8081/sandbox.html");
        await page.goto("http://127.0.0.1:8080");
        await expect(
          page.getByRole("combobox", { name: "Tool", exact: true }),
        ).toHaveValue("visualize", { timeout: 20_000 });
        const rtc = address
          ? `
          try {
          const pc = new RTCPeerConnection({iceServers:[{urls:"stun:${address}:${String(udp.address().port)}"}]});
          pc.createDataChannel('probe');
          pc.createOffer().then(offer=>pc.setLocalDescription(offer)).then(()=>{
            setTimeout(()=>{pc.close();document.querySelector('#rtc').textContent='done'},1500);
          }).catch(()=>{pc.close();document.querySelector('#rtc').textContent='failed'});
          } catch {document.querySelector('#rtc').textContent='failed'}
        `
          : "document.querySelector('#rtc').textContent='no local UDP interface'";
        await page.getByRole("textbox", { name: "Input", exact: true }).fill(
          JSON.stringify({
            title: "Reference host proof",
            html: `<button id="inc">Count: 0</button><p id="rtc">pending</p><script>document.getElementById('inc').onclick=()=>document.getElementById('inc').textContent='Count: 1';${rtc}</script>`,
          }),
        );
        const sandboxResponse = page.waitForResponse((response) =>
          response.url().startsWith("http://localhost:8081/sandbox.html"),
        );
        await page.getByRole("button", { name: "Call Tool" }).click();
        const response = await sandboxResponse;
        expect(response.headers()["connection-allowlist"]).toBe(
          enforced ? "()" : undefined,
        );
        const outer = page.frameLocator("iframe");
        const app = outer.frameLocator("iframe");
        const guest = app.frameLocator("#visualization");
        await expect(app.getByRole("status")).toHaveText(
          "Reference host proof",
        );
        await guest.getByRole("button", { name: "Count: 0" }).click();
        await expect(
          guest.getByRole("button", { name: "Count: 1" }),
        ).toBeVisible();
        await expect(guest.locator("#rtc")).toHaveText(
          /done|failed|no local UDP interface/,
        );
        // Same-origin proxy fetch is allowed by its CSP. This tests that the
        // new host response header independently prevents it.
        const proxyFetch = await outer.locator("body").evaluate(async () => {
          try {
            const response = await fetch("/sandbox.html?probe=1");
            return response.ok;
          } catch {
            return false;
          }
        });
        expect(proxyFetch).toBe(!enforced);
        console.log(
          `${mode}: proxy fetch=${String(proxyFetch)}, guest UDP packets=${address ? String(packets) : "SKIP (no interface)"}`,
        );
        if (address) {
          if (enforced) expect(packets).toBe(0);
          else expect(packets).toBeGreaterThan(0);
        }
        await page.screenshot({
          path: testInfo.outputPath(`reference-${mode}.png`),
          fullPage: true,
        });
        await page.getByTitle("Close").click();
        await expect(page.locator("iframe")).toHaveCount(0);
      } finally {
        await page.close();
        await stop(host);
        udp.close();
      }
    }
  } finally {
    await stop(gateway);
  }
});
