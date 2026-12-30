import { App } from "@modelcontextprotocol/ext-apps";
import {
  maxWidgetHeight,
  minWidgetHeight,
  resizeSchema,
  visualizeSchema,
} from "./contracts.js";

const status = document.querySelector("#status");
const frame = document.querySelector("#visualization");

if (!(status instanceof HTMLElement) || !(frame instanceof HTMLIFrameElement)) {
  throw new Error("Missing Showcery viewer elements");
}

// A single trusted policy applies to the outer viewer and its srcdoc child.
const policy = document.querySelector(
  'meta[http-equiv="Content-Security-Policy"]',
);
if (!(policy instanceof HTMLMetaElement) || !policy.content) {
  throw new Error("Missing Showcery CSP");
}
const prefix = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy.content}"><meta name="viewport" content="width=device-width, initial-scale=1">`;

// The reporter lives in the opaque child; all its messages are untrusted.
// Measuring max-content avoids the viewport-height floor when content shrinks.
const reporter = `<script>(() => {
  addEventListener("DOMContentLoaded", () => {
    const root = document.documentElement;
    const body = document.body;
    if (!body) return;
    let scheduled = false, previous = 0;
    const measure = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const original = root.style.height;
        root.style.height = "max-content";
        const margin = parseFloat(getComputedStyle(body).marginBottom) || 0;
        const content = Math.max(root.getBoundingClientRect().height,
          body.offsetTop + body.scrollHeight + margin);
        root.style.height = original;
        const height = Math.min(${String(maxWidgetHeight)}, Math.max(${String(minWidgetHeight)}, Math.ceil(content)));
        if (height === previous) return;
        previous = height;
        parent.postMessage({type:"showcery:resize", height}, "*");
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(body);
    new MutationObserver(measure).observe(body, {
      subtree: true, childList: true, attributes: true, characterData: true
    });
    addEventListener("resize", measure);
    measure();
  }, {once: true});
})();</script>`;

const app = new App({ name: "Showcery", version: "0.1.0" });

let settled = false;
let pendingHeight = 0;
let resizeTimer: number | undefined;

const receiveSize = (event: MessageEvent<unknown>) => {
  if (
    frame.hidden ||
    !frame.isConnected ||
    event.source !== frame.contentWindow ||
    event.origin !== "null"
  )
    return;
  const parsed = resizeSchema.safeParse(event.data);
  if (!parsed.success) return;
  pendingHeight = parsed.data.height;
  if (resizeTimer !== undefined) return;
  // Coalesce bursts from untrusted code; only the nested frame height changes.
  resizeTimer = window.setTimeout(() => {
    resizeTimer = undefined;
    frame.style.height = `${String(pendingHeight)}px`;
  }, 100);
};
window.addEventListener("message", receiveSize);

app.addEventListener("toolresult", (result) => {
  if (settled) return;
  settled = true;
  const parsed = visualizeSchema.safeParse(result.structuredContent);
  if (!parsed.success || result.isError === true) {
    frame.hidden = true;
    frame.removeAttribute("srcdoc");
    status.textContent = "The visualization could not be rendered.";
    return;
  }
  status.textContent = parsed.data.title;
  frame.title = parsed.data.title;
  if (parsed.data.height !== undefined)
    frame.style.height = `${String(parsed.data.height)}px`;
  frame.srcdoc = prefix + reporter + parsed.data.html;
  frame.hidden = false;
});

app.addEventListener("toolcancelled", () => {
  if (settled) return;
  settled = true;
  status.textContent = "Visualization cancelled.";
});

app.onteardown = () => {
  settled = true;
  window.removeEventListener("message", receiveSize);
  window.clearTimeout(resizeTimer);
  frame.remove();
  return {};
};

const applyTheme = (theme: string | undefined) => {
  if (theme === "light" || theme === "dark")
    document.documentElement.style.colorScheme = theme;
};
app.addEventListener("hostcontextchanged", ({ theme }) => {
  applyTheme(theme);
});
await app.connect();
applyTheme(app.getHostContext()?.theme);
