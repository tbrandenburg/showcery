import { test } from "node:test";
import assert from "node:assert/strict";
import { maxHtmlBytes, visualizeSchema } from "../src/contracts.js";

await test("validates title and HTML without changing markup", () => {
  const html = "<svg></svg>";
  assert.deepEqual(visualizeSchema.parse({ title: " Diagram ", html }), {
    title: "Diagram",
    html,
  });
});

await test("rejects empty, unknown and wrongly typed fields", () => {
  for (const input of [
    { title: "", html: "<p>Hi</p>" },
    { title: "A", html: " " },
    { title: "A", html: 1 },
    { title: "A", html: "<p>Hi</p>", extra: true },
    { title: "a".repeat(121), html: "x" },
  ]) {
    assert.equal(visualizeSchema.safeParse(input).success, false);
  }
});

await test("limits UTF-8 bytes, not JavaScript code units", () => {
  const html = "é".repeat(maxHtmlBytes / 2);
  assert.equal(visualizeSchema.safeParse({ title: "A", html }).success, true);
  assert.equal(
    visualizeSchema.safeParse({ title: "A", html: html + "!" }).success,
    false,
  );
});

await test("optional height is a bounded integer in CSS pixels", () => {
  const input = { title: "A", html: "<p>Hi</p>" };
  assert.deepEqual(visualizeSchema.parse(input), input);
  for (const height of [120, 480, 900]) {
    assert.deepEqual(visualizeSchema.parse({ ...input, height }), {
      ...input,
      height,
    });
  }
  for (const height of [119, 901, 480.5, "480", null, Infinity, NaN]) {
    assert.equal(
      visualizeSchema.safeParse({ ...input, height }).success,
      false,
    );
  }
});
