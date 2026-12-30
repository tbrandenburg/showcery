import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { z } from "zod";
import { resourceUri, visualizeSchema } from "../src/contracts.js";

type Input = z.infer<typeof visualizeSchema>;
const enforceAllowlist = process.env["SHOWCERY_FIXTURE_ALLOWLIST"] === "1";

async function withHost(
  page: Page,
  makeInputs: (base: string) => Input[],
  run: (base: string, hits: string[]) => Promise<void>,
  invalidResult = false,
): Promise<void> {
  const client = new Client({ name: "browser-test", version: "0.1.0" });
  await client.connect(
    new StdioClientTransport({ command: "node", args: ["dist/server.js"] }),
  );
  const hits: string[] = [];
  let body = "";
  let viewer = "";
  const hostScript = await readFile("test-dist/host.js", "utf8");
  const server = createServer((request, response) => {
    if (request.url === "/") {
      response.setHeader("content-type", "text/html; charset=utf-8");
      response.end(body);
    } else if (request.url === "/viewer" && enforceAllowlist) {
      response.setHeader("content-type", "text/html; charset=utf-8");
      response.setHeader("Connection-Allowlist", "()");
      response.end(viewer);
    } else if (request.url === "/host.js") {
      response.setHeader("content-type", "text/javascript");
      response.end(hostScript);
    } else if (request.url?.startsWith("/canary")) {
      hits.push(request.url);
      response.end("canary");
    } else {
      response.writeHead(404).end();
    }
  });
  server.on("upgrade", (request, socket) => {
    hits.push(request.url ?? "upgrade");
    socket.destroy();
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address: AddressInfo | string | null = server.address();
    if (!address || typeof address === "string")
      throw new Error("No TCP canary");
    const base = `http://127.0.0.1:${String(address.port)}`;
    const resource = (await client.readResource({ uri: resourceUri }))
      .contents[0];
    if (!resource || !("text" in resource))
      throw new Error("Expected text UI resource");
    viewer = resource.text;
    const inputs = makeInputs(base);
    const calls = await Promise.all(
      inputs.map(async (input) => {
        const result = await client.callTool({
          name: "visualize",
          arguments: input,
        });
        expect(result.isError).not.toBe(true);
        return {
          input,
          result: invalidResult
            ? { content: [], structuredContent: { html: 123 } }
            : result,
        };
      }),
    );
    const payload = JSON.stringify({
      resource: resource.text,
      calls,
    }).replaceAll("<", "\\u003c");
    body = `<!doctype html><p id="privileged">0</p>${calls.map((_, i) => `<section><span id="ready-${String(i)}">waiting</span><button id="deliver-${String(i)}" disabled>Deliver</button><button id="replay-${String(i)}" disabled>Replay</button><button id="cancel-${String(i)}" disabled>Cancel</button><button id="dispose-${String(i)}" disabled>Dispose</button><button id="theme-${String(i)}">Theme</button><iframe id="app-${String(i)}" data-auto-resize="true" ${enforceAllowlist ? 'data-document-url="/viewer"' : ""} sandbox="allow-scripts" style="width: 800px;height: 500px"></iframe></section>`).join("")}<script type="application/json" id="payload">${payload}</script><script type="module" src="/host.js"></script>`;
    const viewerResponse = enforceAllowlist
      ? page.waitForResponse((response) => response.url() === `${base}/viewer`)
      : undefined;
    await page.goto(base);
    if (viewerResponse) {
      expect((await viewerResponse).headers()["connection-allowlist"]).toBe(
        "()",
      );
    }
    for (const [i] of inputs.entries())
      await expect(page.locator(`#ready-${String(i)}`)).toHaveText("ready");
    await run(base, hits);
  } finally {
    await page.goto("about:blank");
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
    await client.close();
  }
}

test("two actual tool results stay independent; partial, replay and teardown", async ({
  page,
}) => {
  await withHost(
    page,
    () => [
      {
        title: "Diagram",
        height: 200,
        html: '<svg width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="red"/></svg>',
      },
      {
        title: "Counter",
        html: '<canvas width="50" height="50"></canvas><button id="inc">Count: 0</button><script>let n = 0; const b = document.getElementById("inc"); b.onclick = () => b.textContent = "Count: " + ++n; document.querySelector("canvas").getContext("2d").fillRect(0,0,20,20);</script>',
      },
    ],
    async () => {
      const first = page.frameLocator("#app-0");
      const second = page.frameLocator("#app-1");
      await expect(first.getByRole("status")).toHaveText(
        "Waiting for visualization…",
      );
      await expect(first.locator("#visualization")).toBeHidden();
      await expect(second.getByRole("status")).toHaveText(
        "Waiting for visualization…",
      );
      await page.locator("#deliver-0").click();
      await page.locator("#deliver-1").click();
      await expect(first.getByRole("status")).toHaveText("Diagram");
      await expect(second.getByRole("status")).toHaveText("Counter");
      await expect(first.locator("#visualization")).toHaveCSS(
        "height",
        "120px",
      );
      await expect(second.locator("#visualization")).toHaveCSS(
        "height",
        "120px",
      );
      await expect(second.locator("html")).toHaveCSS("color-scheme", "light");
      await page.locator("#theme-1").click();
      await expect(second.locator("html")).toHaveCSS("color-scheme", "dark");
      await expect(first.locator("html")).toHaveCSS("color-scheme", "light");
      await page.locator("#app-1").evaluate((element) => {
        element.style.width = "420px";
      });
      await expect(second.locator("#visualization")).toHaveCSS(
        "width",
        "420px",
      );
      await expect(first.locator("#visualization")).toHaveAttribute(
        "sandbox",
        "allow-scripts",
      );
      await expect(
        first.frameLocator("#visualization").locator("circle"),
      ).toBeVisible();
      const widget = second.frameLocator("#visualization");
      await expect(widget.locator("canvas")).toBeVisible();
      await widget.getByRole("button", { name: "Count: 0" }).click();
      await expect(
        widget.getByRole("button", { name: "Count: 1" }),
      ).toBeVisible();
      await page.locator("#replay-0").click();
      await expect(first.getByRole("status")).toHaveText("Diagram");
      await expect(first.locator("#visualization")).toHaveCSS(
        "height",
        "120px",
      );
      await expect(
        first.frameLocator("#visualization").locator("circle"),
      ).toBeVisible();
      await page.locator("#dispose-0").click();
      await expect(page.locator("#ready-0")).toHaveText("disposed");
      await expect(page.locator("#app-0")).toHaveCount(0);
      await expect(
        widget.getByRole("button", { name: "Count: 1" }),
      ).toBeVisible();
    },
  );
});

test("content grows and shrinks with width and interaction; resize messages stay bounded", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await withHost(
    page,
    () => [
      {
        title: "Responsive",
        html: `<style>body{margin:0}#content{height:240px}@media(max-width:500px){#content{height:920px}}</style>
        <button id="toggle">Toggle extra</button><main id="content"></main><section id="extra" hidden style="height:300px"></section>
        <script>document.getElementById("toggle").onclick=()=>{const extra=document.getElementById("extra");extra.hidden=!extra.hidden;}</script>`,
      },
      {
        title: "Neighbor",
        html: "<p>Unaffected</p>",
      },
    ],
    async () => {
      const wrapper = page.locator("#app-0");
      const app = page.frameLocator("#app-0");
      const nested = app.locator("#visualization");
      const widget = app.frameLocator("#visualization");
      const neighbor = page.frameLocator("#app-1").locator("#visualization");
      const height = () => nested.evaluate((el) => el.clientHeight);
      const fits = () => {
        const html = widget.locator("html");
        return html.evaluate((el) => el.scrollHeight <= el.clientHeight);
      };
      const outerFits = () => {
        const html = app.locator("html");
        return html.evaluate((el) => el.scrollHeight <= el.clientHeight);
      };
      await page.locator("#deliver-0").click();
      await page.locator("#deliver-1").click();
      await expect(neighbor).toHaveCSS("height", "120px");
      await expect.poll(height).toBeGreaterThan(240);
      await expect.poll(height).toBeLessThan(300);
      await wrapper.evaluate((el) => {
        el.style.width = "374px";
      });
      await expect.poll(height).toBeGreaterThan(920);
      await expect.poll(fits).toBe(true);
      await expect.poll(outerFits).toBe(true);
      await widget.locator("#toggle").click();
      await expect.poll(height).toBeGreaterThan(1220);
      await expect.poll(fits).toBe(true);
      await expect.poll(outerFits).toBe(true);
      await widget.locator("#toggle").click();
      await expect.poll(height).toBeLessThan(1000);
      await expect.poll(fits).toBe(true);
      await expect.poll(outerFits).toBe(true);
      const settledHeight = await height();

      // A correctly shaped message from the host or a sibling is not accepted.
      await page.evaluate(() => {
        const iframe = document.querySelector("#app-0");
        if (!(iframe instanceof HTMLIFrameElement))
          throw new Error("Missing frame");
        iframe.contentWindow?.postMessage(
          { type: "showcery:resize", height: 1300 },
          "*",
        );
      });
      await widget.locator("body").evaluate(() => {
        for (const height of [0, 1441, 200.5, "600", null])
          parent.postMessage({ type: "showcery:resize", height }, "*");
        parent.postMessage(
          { type: "showcery:resize", height: 1300, extra: true },
          "*",
        );
        top?.frames[1]?.postMessage(
          { type: "showcery:resize", height: 1300 },
          "*",
        );
      });
      await page.waitForTimeout(300);
      expect(await height()).toBe(settledHeight);
      await expect(neighbor).toHaveCSS("height", "120px");
      await expect(page.locator("#privileged")).toHaveText("0");

      // Overflow beyond the cap remains available by scrolling, not clipped.
      await widget.locator("#content").evaluate((el) => {
        el.style.height = "2000px";
      });
      await expect(nested).toHaveCSS("height", "1440px");
      await expect.poll(fits).toBe(false);
      await wrapper.evaluate((el) => {
        el.style.width = "800px";
      });
      await widget.locator("#content").evaluate((el) => {
        el.style.removeProperty("height");
      });
      await expect.poll(height).toBeLessThan(300);
      await expect.poll(fits).toBe(true);
    },
  );
});

test("cancelled and invalid results never execute HTML", async ({ page }) => {
  await withHost(
    page,
    () => [{ title: "Never", html: "<h1>Never</h1>" }],
    async () => {
      const app = page.frameLocator("#app-0");
      await page.locator("#cancel-0").click();
      await expect(app.getByRole("status")).toHaveText(
        "Visualization cancelled.",
      );
      await page.locator("#deliver-0").click();
      await expect(app.locator("#visualization")).toBeHidden();
    },
  );
  await withHost(
    page,
    () => [{ title: "Never", html: "<h1>Never</h1>" }],
    async () => {
      await page.locator("#deliver-0").click();
      const app = page.frameLocator("#app-0");
      await expect(app.getByRole("status")).toHaveText(
        "The visualization could not be rendered.",
      );
      await expect(app.locator("#visualization")).toBeHidden();
    },
    true,
  );
});

test("generated script cannot access host, forge privileged messages or reach loopback HTTP", async ({
  page,
}) => {
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  const observed: string[] = [];
  const blocked = new Map<string, string>();
  page.on("requestfailed", (request) => {
    blocked.set(request.url(), request.failure()?.errorText ?? "unknown");
  });
  page.on("request", (request) => {
    if (request.url().includes("/canary/")) observed.push(request.url());
  });
  await withHost(
    page,
    (base) => [
      {
        title: "Probe",
        html: `<meta http-equiv="Content-Security-Policy" content="default-src * 'unsafe-inline' 'unsafe-eval'"><div id="probe">pending</div>
      <img src="${base}/canary/image"><script src="${base}/canary/script"></script>
      <link rel="stylesheet" href="${base}/canary/style"><iframe src="${base}/canary/frame"></iframe>
      <style>@font-face{font-family:probe;src:url('${base}/canary/font')}#probe{font-family:probe}</style>
      <form action="${base}/canary/form"><button>Submit</button></form>
      <a id="download" href="data:text/plain,probe" download="probe.txt">Download</a><button id="navigate">Navigate</button><button id="escape">Escape</button><script>
      const out = document.getElementById('probe');
      const denied = fn => {try {fn();return false;}catch{return true;}};
      const checks = [denied(()=>parent.document.body),denied(()=>top.document.body),denied(()=>localStorage.getItem('secret')),denied(()=>document.cookie)];
      const url = '${base}/canary/';
      fetch(url+'fetch').catch(()=>{});try{const x=new XMLHttpRequest();x.open('GET',url+'xhr');x.send()}catch{}
      try{new WebSocket(url.replace('http','ws')+'ws')}catch{}
      navigator.sendBeacon(url+'beacon','probe');
      try{document.querySelector('form').submit()}catch{}
      const notify=(target,method,params,id)=>target.postMessage({jsonrpc:'2.0',method,params,...(id?{id}: {})},'*');
      notify(top,'tools/call',{name:'visualize',arguments:{}},1);
      notify(top,'ui/message',{role:'user',content:[{type:'text',text:'probe'}]},2);
      notify(top,'ui/open-link',{url:url+'open'},3);
      notify(top,'ui/update-model-context',{content:[{type:'text',text:'probe'}]},4);
      notify(top,'ui/notifications/size-changed',{height:9999});
      notify(parent,'ui/notifications/tool-result',{content:[],structuredContent:{title:'FORGED',html:'<h1>FORGED</h1>'}});
      try{top.frames[1].postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:{content:[],structuredContent:{title:'FORGED',html:'<h1>FORGED</h1>'}}},'*')}catch{}
      document.getElementById('navigate').onclick=()=>{location.href=url+'navigate'};
      document.getElementById('escape').onclick=()=>{try{top.location.href=url+'top'}catch{};try{window.open(url+'popup')}catch{};};
      out.textContent=checks.every(Boolean)?'denied':'ESCAPED';
      </script>`,
      },
      { title: "Neighbor", html: "<p>Unaffected</p>" },
    ],
    async (base, hits) => {
      // Positive control proves the local canary is reachable in this browser.
      await page.evaluate(async () => {
        await fetch("/canary/control");
      });
      expect(hits).toContain("/canary/control");
      await page.locator("#deliver-0").click();
      const app = page.frameLocator("#app-0");
      const widget = app.frameLocator("#visualization");
      await expect(widget.locator("#probe")).toHaveText("denied");
      await widget.locator("#download").click();
      await widget.locator("#escape").click();
      await expect(page).toHaveURL(base + "/");
      expect(page.context().pages()).toHaveLength(1);
      await expect(page.frameLocator("#app-1").getByRole("status")).toHaveText(
        "Waiting for visualization…",
      );
      await page.locator("#deliver-1").click();
      await expect(page.frameLocator("#app-1").getByRole("status")).toHaveText(
        "Neighbor",
      );
      await expect(app.getByRole("status")).toHaveText("Probe");
      await expect(page.locator("#privileged")).toHaveText("0");
      await widget.locator("#navigate").click();
      await expect(app.getByRole("status")).toHaveText("Probe");
      // Delivery and navigation are asynchronous; observe a bounded window.
      await page.waitForTimeout(600);
      await expect
        .poll(() => hits.filter((hit) => hit !== "/canary/control"), {
          timeout: 1000,
        })
        .toEqual([]);
      for (const url of observed.filter(
        (url) => !url.endsWith("/canary/control"),
      )) {
        expect(blocked.get(url), url).toBeDefined();
      }
      expect(hits).toEqual(["/canary/control"]);
      expect(downloads).toBe(0);
      await expect(page.locator("#privileged")).toHaveText("0");
    },
  );
});

test("meta refresh cannot initiate a network navigation", async ({ page }) => {
  await withHost(
    page,
    (base) => [
      {
        title: "Refresh",
        html: `<meta http-equiv="refresh" content="0;url=${base}/canary/refresh"><p>Refresh probe</p>`,
      },
    ],
    async (_, hits) => {
      await page.locator("#deliver-0").click();
      await expect(page.frameLocator("#app-0").getByRole("status")).toHaveText(
        "Refresh",
      );
      await page.waitForTimeout(600);
      expect(hits).toEqual([]);
    },
  );
});

test("WebRTC UDP canary (requires a reachable non-loopback local interface)", async ({
  page,
}) => {
  // A loopback-only STUN address can be ignored by browsers. Require a positive
  // control before a zero-packet result is called a pass.
  let address: string | undefined;
  try {
    address = Object.values(networkInterfaces())
      .flatMap((entries) => entries ?? [])
      .find((entry) => entry.family === "IPv4" && !entry.internal)?.address;
  } catch {
    // The local executor may deny interface enumeration.
  }
  if (enforceAllowlist && process.env["CI"]) expect(address).toBeDefined();
  test.skip(
    !address,
    "No usable local interface for a WebRTC positive control",
  );
  if (!address) return;
  const hostAddress = address;
  const udp = createSocket("udp4");
  const controlUdp = createSocket("udp4");
  let baseline = 0;
  controlUdp.on("message", () => {
    baseline++;
  });
  let packets = 0;
  udp.on("message", () => {
    packets++;
  });
  try {
    await new Promise<void>((resolve, reject) => {
      udp.once("error", reject);
      udp.bind(0, address, resolve);
    });
    await new Promise<void>((resolve, reject) => {
      controlUdp.once("error", reject);
      controlUdp.bind(0, address, resolve);
    });
    const htmlFor = (port: number) => `<p id="rtc">pending</p><script>
      const pc = new RTCPeerConnection({iceServers:[{urls:${JSON.stringify(`stun:${hostAddress}:${String(port)}`)}}]});
      pc.createDataChannel('probe');
      pc.createOffer().then(offer=>pc.setLocalDescription(offer)).then(()=>{
        document.querySelector('#rtc').textContent='started';
        setTimeout(()=>{pc.close();document.querySelector('#rtc').textContent='done'},1500);
      }).catch(()=>{document.querySelector('#rtc').textContent='failed'});
      </script>`;
    await withHost(
      page,
      () => [{ title: "RTC probe", html: htmlFor(udp.address().port) }],
      async () => {
        await page.evaluate((markup) => {
          const control = document.createElement("iframe");
          control.id = "rtc-control";
          control.sandbox.add("allow-scripts");
          control.srcdoc = markup;
          document.body.append(control);
        }, htmlFor(controlUdp.address().port));
        await expect(
          page.frameLocator("#rtc-control").locator("#rtc"),
        ).toHaveText("done");
        await page.locator("#rtc-control").evaluate((control) => {
          control.remove();
        });
        if (enforceAllowlist && process.env["CI"])
          expect(baseline).toBeGreaterThan(0);
        test.skip(
          baseline === 0,
          "STUN positive control emitted no packets; cannot prove WebRTC isolation",
        );
        await page.locator("#deliver-0").click();
        await expect(
          page
            .frameLocator("#app-0")
            .frameLocator("#visualization")
            .locator("#rtc"),
        ).toHaveText("done");
        expect(
          packets,
          "Generated widget must not reach the controlled UDP listener",
        ).toBe(0);
      },
    );
  } finally {
    udp.close();
    controlUdp.close();
  }
});
