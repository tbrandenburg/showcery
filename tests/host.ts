import {
  AppBridge,
  PostMessageTransport,
} from "@modelcontextprotocol/ext-apps/app-bridge";
import { z } from "zod";
import { visualizeSchema } from "../src/contracts.js";

const data = document.querySelector("#payload");
const frame = document.querySelector("#app");
if (
  !(data instanceof HTMLScriptElement) ||
  !(frame instanceof HTMLIFrameElement) ||
  !frame.contentWindow
) {
  throw new Error("Missing host fixture elements");
}

const schema = z.object({
  resource: z.string(),
  input: visualizeSchema,
  result: z.object({
    content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
    structuredContent: visualizeSchema,
  }),
});
const raw: unknown = JSON.parse(data.textContent);
const payload = schema.parse(raw);
const bridge = new AppBridge(
  null,
  { name: "Showcery test host", version: "0.1.0" },
  {},
);
bridge.addEventListener("initialized", () => {
  void bridge
    .sendToolInput({ arguments: payload.input })
    .then(() => bridge.sendToolResult(payload.result))
    .catch((error: unknown) => {
      document.body.textContent = String(error);
    });
});
await bridge.connect(
  new PostMessageTransport(frame.contentWindow, frame.contentWindow),
);
frame.srcdoc = payload.resource;
