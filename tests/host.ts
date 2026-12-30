import {
  AppBridge,
  PostMessageTransport,
} from "@modelcontextprotocol/ext-apps/app-bridge";
import { z } from "zod";
import { visualizeSchema } from "../src/contracts.js";

const data = document.querySelector("#payload");
const output = document.querySelector("#privileged");
if (!(data instanceof HTMLScriptElement) || !(output instanceof HTMLElement)) {
  throw new Error("Missing host fixture elements");
}

const schema = z.object({
  resource: z.string(),
  calls: z.array(
    z.object({
      input: visualizeSchema,
      result: z.object({
        content: z.array(
          z.object({ type: z.literal("text"), text: z.string() }),
        ),
        structuredContent: z.record(z.string(), z.unknown()).optional(),
      }),
    }),
  ),
});
const raw: unknown = JSON.parse(data.textContent);
const payload = schema.parse(raw);
let privileged = 0;
const record = () => {
  output.textContent = String(++privileged);
};
const reportError = (error: unknown) => {
  output.textContent = String(error);
};

for (const [index, call] of payload.calls.entries()) {
  const frame = document.querySelector(`#app-${String(index)}`);
  const ready = document.querySelector(`#ready-${String(index)}`);
  const deliver = document.querySelector(`#deliver-${String(index)}`);
  const replay = document.querySelector(`#replay-${String(index)}`);
  const cancel = document.querySelector(`#cancel-${String(index)}`);
  const theme = document.querySelector(`#theme-${String(index)}`);
  const dispose = document.querySelector(`#dispose-${String(index)}`);
  if (
    !(frame instanceof HTMLIFrameElement) ||
    !frame.contentWindow ||
    !(ready instanceof HTMLElement) ||
    !(deliver instanceof HTMLButtonElement) ||
    !(replay instanceof HTMLButtonElement) ||
    !(cancel instanceof HTMLButtonElement) ||
    !(theme instanceof HTMLButtonElement) ||
    !(dispose instanceof HTMLButtonElement)
  ) {
    throw new Error("Missing per-app fixture elements");
  }
  const bridge = new AppBridge(
    null,
    { name: "Showcery test host", version: "0.1.0" },
    { openLinks: {}, serverTools: {}, updateModelContext: { text: {} } },
    {
      hostContext: {
        theme: "light",
        displayMode: "inline",
        availableDisplayModes: ["inline"],
      },
    },
  );
  // These handlers are canaries, never real privileged actions.
  bridge.oncalltool = () => {
    record();
    return Promise.resolve({ content: [] });
  };
  bridge.onmessage = () => {
    record();
    return Promise.resolve({});
  };
  bridge.onopenlink = () => {
    record();
    return Promise.resolve({});
  };
  bridge.onupdatemodelcontext = () => {
    record();
    return Promise.resolve({});
  };
  bridge.addEventListener("sizechange", ({ height }) => {
    if (height === 9999) record();
    if (
      frame.dataset["autoResize"] === "true" &&
      height !== undefined &&
      height > 0 &&
      height <= 1600
    ) {
      frame.style.height = `${String(height)}px`;
    }
  });

  bridge.addEventListener("initialized", () => {
    void bridge
      .sendToolInputPartial({
        arguments: {
          html: "<h1>PARTIAL</h1><script>window.name='partial-executed'</script>",
        },
      })
      .then(() => bridge.sendToolInput({ arguments: call.input }))
      .then(() => {
        ready.textContent = "ready";
        deliver.disabled = false;
        cancel.disabled = false;
      })
      .catch(reportError);
  });
  deliver.addEventListener("click", () => {
    void bridge
      .sendToolResult(call.result)
      .then(() => {
        replay.disabled = false;
        dispose.disabled = false;
      })
      .catch(reportError);
  });
  replay.addEventListener("click", () => {
    void bridge
      .sendToolResult({
        content: [],
        structuredContent: { title: "STALE", html: "<h1>STALE</h1>" },
      })
      .catch(reportError);
  });
  cancel.addEventListener("click", () => {
    void bridge
      .sendToolCancelled({ reason: "test cancellation" })
      .catch(reportError);
  });
  theme.addEventListener("click", () => {
    bridge.setHostContext({ theme: "dark" });
  });
  dispose.addEventListener("click", () => {
    void bridge
      .teardownResource({})
      .then(() => {
        frame.remove();
        return bridge.close();
      })
      .then(() => {
        ready.textContent = "disposed";
      })
      .catch(reportError);
  });
  await bridge.connect(
    new PostMessageTransport(frame.contentWindow, frame.contentWindow),
  );
  const documentUrl = frame.dataset["documentUrl"];
  if (documentUrl) frame.src = documentUrl;
  else frame.srcdoc = payload.resource;
}
