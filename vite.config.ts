import react from "@vitejs/plugin-react";
import { execFileSync } from "node:child_process";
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

const readCurrentCommit = () => {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return "unknown";
  }
};

// The build time tells apart two builds of one commit.
const applicationBuild = `${readCurrentCommit()}-${new Date().toISOString()}`;

/**
 * An open tab compares version.json with the value built into its code and
 * offers a reload when they differ (ADR-021 section 4 of VTK IAM).
 */
const writeVersionFile = (): Plugin => ({
  name: "write-version-file",
  apply: "build",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: `${JSON.stringify({ build: applicationBuild })}\n`,
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), moveStylesheetsToEndOfBody(), writeVersionFile()],
  define: { __APP_BUILD__: JSON.stringify(applicationBuild) },
  optimizeDeps: {
    exclude: ["js-big-decimal"],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
