import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("public/rtk/client/dist", { recursive: true });
const sdk = readFileSync(
  "node_modules/@cloudflare/realtimekit/dist/browser.js",
  "utf8",
);
writeFileSync(
  "public/rtk/client/dist/index.es.js",
  sdk + "\nexport default RealtimeKitClient;\n",
);
for (const dir of ["dist/esm", "loader"])
  cpSync(
    "node_modules/@cloudflare/realtimekit-ui/" + dir,
    "public/rtk/ui/" + dir,
    { recursive: true },
  );
