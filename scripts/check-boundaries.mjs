import { readdirSync, readFileSync } from "node:fs";
const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`],
  );
let failed = false;
for (const file of walk("src").filter((f) => /\.tsx?$/.test(f))) {
  const text = readFileSync(file, "utf8");
  const imports = [
    ...text.matchAll(/(?:from\s+|import\s*)['"]([^'"]+)['"]/g),
  ].map((m) => m[1]);
  for (const target of imports) {
    const forbidden = file.startsWith("src/domain/")
      ? ["application", "adapters", "ui", "app"]
      : file.startsWith("src/application/")
        ? ["adapters", "ui", "app"]
        : file.startsWith("src/ui/")
          ? ["adapters", "app"]
          : [];
    if (
      forbidden.some((layer) => new RegExp(`(^|/)${layer}(/|$)`).test(target))
    ) {
      console.error(`${file}: forbidden dependency ${target}`);
      failed = true;
    }
  }
}
if (failed) process.exit(1);
console.log("Architecture import boundaries passed.");
