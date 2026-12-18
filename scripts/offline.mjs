import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

export function generateWorker(out) {
  const files = [
    "index.html",
    "manifest.webmanifest",
    "marca.svg",
    "serra.svg",
    "192.png",
    "512.png",
    ...readdirSync(out + "/_next/static", { recursive: true })
      .filter((file) => /\.(js|css|woff2)$/.test(file))
      .map((file) => "_next/static/" + file.replaceAll("\\", "/"))
      .sort(),
  ];
  const assets = files.map((file) =>
    file === "index.html" ? "/" : "/" + file,
  );
  const version = createHash("sha256").update(JSON.stringify(assets));
  for (const file of files) version.update(readFileSync(out + "/" + file));
  const code = readFileSync(new URL("./worker.js", import.meta.url), "utf8");
  const id = version.update(code).digest("hex").slice(0, 20);
  writeFileSync(
    out + "/sw.js",
    `const version="${id}", assets=${JSON.stringify(assets)};\n` + code,
  );
  return assets.length;
}
