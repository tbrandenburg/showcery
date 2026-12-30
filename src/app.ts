import { App } from "@modelcontextprotocol/ext-apps";
import { visualizeSchema } from "./contracts.js";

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

const app = new App({ name: "Showcery", version: "0.1.0" });

let settled = false;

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
  frame.srcdoc = prefix + parsed.data.html;
  frame.hidden = false;
});

app.addEventListener("toolcancelled", () => {
  if (settled) return;
  settled = true;
  status.textContent = "Visualization cancelled.";
});

app.onteardown = () => {
  settled = true;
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
