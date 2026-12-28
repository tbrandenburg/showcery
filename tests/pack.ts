import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { z } from "zod";
import { resourceUri, visualizeSchema } from "../src/contracts.js";

const temp = await mkdtemp(".pack-");
try {
  const output = execFileSync(
    "npm",
    ["pack", "--json", "--pack-destination", temp],
    { encoding: "utf8" },
  );
  const raw: unknown = JSON.parse(output);
  const [pack] = z
    .array(
      z.object({
        filename: z.string(),
        files: z.array(z.object({ path: z.string() })),
      }),
    )
    .parse(raw);
  if (!pack) throw new Error("No package generated");
  const actual = pack.files.map((file) => file.path).sort();
  const expected = [
    "LICENSE",
    "README.md",
    "SECURITY.md",
    "dist/app.html",
    "dist/server.js",
    "package.json",
  ].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(`Unexpected packaged files: ${actual.join(", ")}`);
  await writeFile(resolve(temp, "package.json"), '{"private":true}', "utf8");
  execFileSync(
    "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      resolve(temp, pack.filename),
    ],
    { cwd: temp, stdio: "inherit" },
  );
  const executable = resolve(temp, "node_modules/showcery/dist/server.js");
  const client = new Client({ name: "pack-smoke", version: "0.1.0" });
  await client.connect(
    new StdioClientTransport({
      command: "node",
      args: [executable],
      cwd: resolve(temp),
    }),
  );
  try {
    const tools = await client.listTools();
    if (tools.tools[0]?.name !== "visualize" || tools.tools.length !== 1)
      throw new Error("Packaged tool missing");
    const resource = await client.readResource({ uri: resourceUri });
    if (resource.contents.length !== 1)
      throw new Error("Packaged UI resource missing");
    const result = await client.callTool({
      name: "visualize",
      arguments: { title: "Smoke", html: "<p>Ready</p>" },
    });
    if (
      result.isError === true ||
      visualizeSchema.parse(result.structuredContent).html !== "<p>Ready</p>"
    )
      throw new Error("Packaged call failed");
  } finally {
    await client.close();
  }
  console.log("Packed Node executable verified");
} finally {
  await rm(temp, { recursive: true, force: true });
}
