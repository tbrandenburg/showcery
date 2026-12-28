import { App } from "@modelcontextprotocol/ext-apps";
import { visualizeSchema } from "./contracts.js";

const status = document.querySelector("#status");
const frame = document.querySelector("#visualization");

if (!(status instanceof HTMLElement) || !(frame instanceof HTMLIFrameElement)) {
  throw new Error("Missing Showcery viewer elements");
}

const csp = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const prefix = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width, initial-scale=1">`;

const app = new App({ name: "Showcery", version: "0.1.0" });

app.addEventListener("toolresult", (result) => {
  const parsed = visualizeSchema.safeParse(result.structuredContent);
  if (!parsed.success || result.isError === true) {
    frame.hidden = true;
    frame.removeAttribute("srcdoc");
    status.textContent = "The visualization could not be rendered.";
    return;
  }
  status.textContent = parsed.data.title;
  frame.title = parsed.data.title;
  frame.srcdoc = prefix + parsed.data.html;
  frame.hidden = false;
});

await app.connect();
