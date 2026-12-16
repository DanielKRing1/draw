import { createHash } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  unlinkSync,
} from "node:fs";
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`],
  );
const sha = (data) => createHash("sha256").update(data).digest("hex");
const optionalModel = JSON.parse(
  readFileSync("src/adapters/processing/anime2sketch-resource.json", "utf8"),
);
const modelBytes = readFileSync(`public${optionalModel.url}`);
if (
  modelBytes.length !== optionalModel.bytes ||
  sha(modelBytes) !== optionalModel.sha256
)
  throw Error("Pinned Anime2Sketch model checksum mismatch");
if (
  sha(readFileSync("src/assets/u2netp.onnx")) !==
  "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8"
)
  throw Error("Pinned U2NetP model checksum mismatch");
const version = sha(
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
).slice(0, 16);
mkdirSync("dist/assets", { recursive: true });
mkdirSync("dist/releases", { recursive: true });
const notices = files("licenses")
  .sort()
  .map((f) => `${f}\n\n${readFileSync(f, "utf8")}`)
  .join("\n\n");
writeFileSync(`dist/assets/LICENSES-${sha(notices).slice(0, 16)}.txt`, notices);
const icon = readFileSync("dist/icon.svg"),
  iconUrl = `/assets/icon-${sha(icon).slice(0, 16)}.svg`;
writeFileSync(`dist${iconUrl}`, icon);
const webmanifest = JSON.parse(
  readFileSync("dist/manifest.webmanifest", "utf8"),
);
webmanifest.icons[0].src = iconUrl;
const manifestBytes = JSON.stringify(webmanifest),
  webmanifestUrl = `/assets/manifest-${sha(manifestBytes).slice(0, 16)}.webmanifest`;
writeFileSync(`dist${webmanifestUrl}`, manifestBytes);
const html = readFileSync("dist/index.html", "utf8")
  .replaceAll("/manifest.webmanifest", webmanifestUrl)
  .replaceAll("/icon.svg", iconUrl);
writeFileSync("dist/index.html", html);
const entry = `/releases/${version}/index.html`;
mkdirSync(`dist/releases/${version}`, { recursive: true });
writeFileSync(`dist${entry}`, html);
unlinkSync("dist/icon.svg");
unlinkSync("dist/manifest.webmanifest");
const assets = [...files("dist/assets"), `dist${entry}`].map((path) => {
  const bytes = readFileSync(path);
  return { url: path.slice(4), sha256: sha(bytes), bytes: bytes.byteLength };
});
writeFileSync(
  `dist/releases/${version}.json`,
  JSON.stringify({ version, entry, assets }),
);
writeFileSync(
  "dist/latest.json",
  JSON.stringify({ version, manifestUrl: `/releases/${version}.json` }),
);
console.log(`Offline release ${version}: ${assets.length} verified files`);
