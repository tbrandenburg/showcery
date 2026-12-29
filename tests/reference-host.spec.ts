import { spawn, type ChildProcess } from "node:child_process";
import { createSocket } from "node:dgram";
import { writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { expect, firefox, test } from "@playwright/test";

// An opt-in experiment with the upstream MCP Apps basic-host, not a new
// Showcery host. The scratch checkout adds a conditional response header.
const referenceHost = process.env["SHOWCERY_REFERENCE_HOST"];
test.skip(!referenceHost, "Run the reference-host diagnostic job");
// Use full Chromium rather than the headless shell for browser resource hints.
test.use({ channel: "chromium" });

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

async function listen(server: Server, address: string): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, address, resolve);
  });
  const bound = server.address();
  if (!bound || typeof bound === "string")
    throw new Error("Missing local TCP listener");
  return bound.port;
}

test("reference host: connection allowlist and real MCP widget", async ({
  browser,
}, testInfo) => {
  test.setTimeout(180_000);
  if (!referenceHost) throw new Error("Missing scratch reference host");
  expect(Number(browser.version().split(".")[0])).toBeGreaterThanOrEqual(152);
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
  let unsupported: Awaited<ReturnType<typeof firefox.launch>> | undefined;
  try {
    await ready("http://127.0.0.1:3001/healthz");
    if (process.env["SHOWCERY_TEST_FIREFOX"] === "1")
      unsupported = await firefox.launch({ channel: "firefox" });
    const modes = ["control", "restricted"];
    if (unsupported) modes.push("unsupported-firefox");
    let speculativePositive = false;
    for (const mode of modes) {
      const isUnsupported = mode === "unsupported-firefox";
      const enforced = mode !== "control";
      const activeBrowser = isUnsupported ? unsupported : browser;
      if (!activeBrowser) throw new Error("Missing test browser");
      const udp = createSocket("udp4");
      let packets = 0;
      let turnConnections = 0;
      let preconnectConnections = 0;
      const turn = createServer((socket) => {
        turnConnections++;
        socket.destroy();
      });
      const preconnect = createServer((socket) => {
        preconnectConnections++;
        socket.destroy();
      });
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
      const page = await activeBrowser.newPage();
      let udpBound = false;
      try {
        let turns = "";
        if (address && !isUnsupported) {
          await new Promise<void>((resolve, reject) => {
            udp.once("error", reject);
            udp.bind(0, address, resolve);
          });
          udpBound = true;
          const port = await listen(turn, address);
          const speculativePort = await listen(preconnect, "127.0.0.1");
          turns = JSON.stringify({
            stun: `stun:${address}:${String(udp.address().port)}`,
            turn: `turn:${address}:${String(port)}?transport=tcp`,
            preconnect: `http://127.0.0.1:${String(speculativePort)}`,
          });
        }
        await ready("http://127.0.0.1:8080");
        await ready("http://127.0.0.1:8081/sandbox.html");
        await page.goto("http://127.0.0.1:8080");
        await expect(
          page.getByRole("combobox", { name: "Tool", exact: true }),
        ).toHaveValue("visualize", { timeout: 20_000 });
        const rtc = turns
          ? `
          const targets=${turns};
          const hint=document.createElement('link');
          hint.rel='preconnect';hint.crossOrigin='anonymous';hint.href=targets.preconnect;document.head.append(hint);
          (async()=>{
            let pc;
            try {
              pc=new RTCPeerConnection({iceServers:[{urls:targets.stun},{urls:targets.turn,username:'fixture',credential:'fixture'}]});
              pc.createDataChannel('probe');
              await pc.setLocalDescription(await pc.createOffer());
              await new Promise(resolve=>setTimeout(resolve,5000));
              document.querySelector('#rtc').textContent='done';
            } catch {document.querySelector('#rtc').textContent='failed'}
            finally {pc?.close()}
          })();
        `
          : "document.querySelector('#rtc').textContent='not tested'";
        await page.getByRole("textbox", { name: "Input", exact: true }).fill(
          JSON.stringify({
            title: "Reference host proof",
            html: `<button id="inc">Count: 0</button><p id="rtc">pending</p><p id="http">pending</p><script>document.getElementById('inc').onclick=()=>document.getElementById('inc').textContent='Count: 1';fetch('http://localhost:8081/__showcery_probe').then(()=>document.querySelector('#http').textContent='allowed',()=>document.querySelector('#http').textContent='blocked');${rtc}</script>`,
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
        await expect(guest.locator("#http")).toHaveText("blocked");
        await expect(guest.locator("#rtc")).toHaveText(
          turns ? "done" : "not tested",
        );
        // A same-origin proxy fetch is allowed by its CSP. Verify actual
        // receiver hits through the independent trusted host count endpoint.
        const proxyFetch = await outer.locator("body").evaluate(async () => {
          try {
            const response = await fetch("/__showcery_probe");
            return response.ok;
          } catch {
            return false;
          }
        });
        const httpHits = await page.evaluate(async () => {
          const response = await fetch("/__showcery_probe_count");
          return Number(await response.text());
        });
        if (mode === "control") speculativePositive = preconnectConnections > 0;
        const evidence = {
          mode,
          runtime: activeBrowser.version(),
          header: response.headers()["connection-allowlist"] ?? null,
          proxyFetch,
          httpHits,
          udpPackets: turns ? packets : null,
          turnTcpConnections: turns ? turnConnections : null,
          preconnectConnections: turns ? preconnectConnections : null,
          preconnectPositiveControl: speculativePositive,
        };
        console.log("REFERENCE_EVIDENCE", JSON.stringify(evidence));
        await writeFile(
          testInfo.outputPath(`reference-${mode}.json`),
          JSON.stringify(evidence, null, 2),
        );
        await page.screenshot({
          path: testInfo.outputPath(`reference-${mode}.png`),
          fullPage: true,
        });
        const allowsProxy = !enforced || isUnsupported;
        expect(proxyFetch).toBe(allowsProxy);
        expect(httpHits).toBe(allowsProxy ? 1 : 0);
        if (turns) {
          if (enforced) {
            expect(packets).toBe(0);
            expect(turnConnections).toBe(0);
            expect(preconnectConnections).toBe(0);
          } else {
            expect(packets).toBeGreaterThan(0);
            expect(turnConnections).toBeGreaterThan(0);
          }
        }
        // Firefox's ignored header is negative compatibility evidence,
        // never a supported configuration.
        await page.getByTitle("Close").click();
        await expect(page.locator("iframe")).toHaveCount(0);
      } finally {
        await page.close();
        await stop(host);
        if (udpBound) udp.close();
        await Promise.all(
          [turn, preconnect]
            .filter((server) => server.listening)
            .map(
              (server) =>
                new Promise<void>((resolve) => {
                  server.close(() => {
                    resolve();
                  });
                }),
            ),
        );
      }
    }
  } finally {
    await unsupported?.close();
    await stop(gateway);
  }
});
