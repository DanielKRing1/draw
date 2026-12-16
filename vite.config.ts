import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`],
  );
const version = createHash("sha256")
  .update(
    [
      ...files("src"),
      ...files("public"),
      ...files("scripts"),
      ...files("licenses"),
      "index.html",
      "package.json",
      "package-lock.json",
      "tsconfig.json",
      "vite.config.ts",
    ]
      .sort()
      .map(
        (f) =>
          `${f}\n${createHash("sha256").update(readFileSync(f)).digest("hex")}`,
      )
      .join("\n"),
  )
  .digest("hex")
  .slice(0, 16);
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5174, host: "0.0.0.0" },
  worker: { format: "es" },
  test: { include: ["tests/**/*.test.ts"], exclude: ["tests/browser/**"] },
});
