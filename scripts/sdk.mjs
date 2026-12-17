import { cpSync, existsSync } from "node:fs";
for (const [name, dir, entry] of [
  ["realtimekit", "client", "dist/index.es.js"],
  ["realtimekit-ui", "ui", "loader/index.es2017.js"],
]) {
  const base = "node_modules/@cloudflare/" + name;
  if (!existsSync(base + "/" + entry))
    throw Error("Instale e confira o SDK " + name);
  for (const folder of dir === "client" ? ["dist"] : ["dist", "loader"])
    cpSync(base + "/" + folder, "public/rtk/" + dir + "/" + folder, {
      recursive: true,
    });
}
