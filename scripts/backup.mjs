import { db } from "./connection.mjs";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
const tables = [
  "members",
  "spaces",
  "roster",
  "channels",
  "contacts",
  "profiles",
  "messages",
  "music",
  "attachments",
];

try {
  await db.connect();
  await db.query("begin transaction isolation level repeatable read read only");
  const snapshot = {
    schemaVersion: 1,
    app: "aura67",
    exportedAt: new Date().toISOString(),
    tables: {},
  };
  for (const table of tables) {
    const check = await db.query(
      "select to_regclass($1) is not null as present",
      ["public." + table],
    );
    if (!check.rows[0]?.present) continue;
    const { rows } = await db.query(`select * from public.${table}`);
    snapshot.tables[table] = rows;
  }
  await db.query("commit");
  const payload = JSON.stringify(snapshot, null, 2);
  const sha256 = createHash("sha256").update(payload).digest("hex");
  const stamp = snapshot.exportedAt.replace(/[:.]/g, "-");
  await mkdir("backups", { recursive: true, mode: 0o700 });
  const target = `backups/aura67-db-${stamp}.json`;
  await writeFile(target, payload, { flag: "wx", mode: 0o600 });
  await writeFile(target + ".sha256", `${sha256}  ${target}\n`, { flag: "wx", mode: 0o600 });
  console.log(`Backup concluído em ${target} (SHA-256: ${sha256})`);
} finally {
  await db.end();
}
