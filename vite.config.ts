import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/**
 * Vite puts the stylesheet (about 555 KB) in <head>, where it blocks the first
 * paint, the static loading text of index.html included. At the end of <body>
 * the browser paints that text first, and still runs the module script only
 * after the stylesheet (D57 of the VTK IAM follow-up plan).
 */
const moveStylesheetsToEndOfBody = (): Plugin => ({
  name: "move-stylesheets-to-end-of-body",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler: (html) => {
      const stylesheetTagPattern = /[ \t]*<link rel="stylesheet"[^>]*>\r?\n?/g;
      const stylesheetTags = (html.match(stylesheetTagPattern) ?? []).map(
        (stylesheetTag) => stylesheetTag.trim()
      );
      return html
        .replace(stylesheetTagPattern, "")
        .replace("</body>", `  ${stylesheetTags.join("\n  ")}\n</body>`);
    },
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), moveStylesheetsToEndOfBody()],
  optimizeDeps: {
    exclude: ["js-big-decimal"],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
