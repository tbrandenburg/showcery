import { z } from "zod";

export const resourceUri = "ui://showcery/visualize.html";
export const maxHtmlBytes = 64 * 1024;

export const minWidgetHeight = 120;
export const maxWidgetHeight = 1440;
export const resizeSchema = z.strictObject({
  type: z.literal("showcery:resize"),
  height: z.number().int().min(minWidgetHeight).max(maxWidgetHeight),
});

export const visualizeSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  height: z.number().int().min(minWidgetHeight).max(900).optional(),
  html: z
    .string()
    .refine(
      (html) =>
        html.trim().length > 0 &&
        new TextEncoder().encode(html).byteLength <= maxHtmlBytes,
      { error: "HTML must be nonempty and at most 64 KiB (UTF-8)" },
    ),
});
