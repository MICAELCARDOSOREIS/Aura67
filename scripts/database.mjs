import pg from "pg";
import { getCACertificates } from "node:tls";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { loadEnvFile } from "node:process";
if (!process.env.DATABASE_URL) loadEnvFile(".env.local");
const url = new URL(process.env.DATABASE_URL);
const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname;
if (
  url.protocol !== "postgresql:" ||
  url.hostname !== "db." + host ||
  !host.endsWith(".supabase.co") ||
  url.pathname !== "/postgres"
)
  throw Error("Confira o projeto de destino.");
const linked = async (name) =>
  readFile("supabase/.temp/" + name, "utf8")
    .then((value) => value.trim())
    .catch((error) => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
const ref = await linked("project-ref");
if (ref && host !== ref + ".supabase.co")
  throw Error("Projeto vinculado diferente do .env.local.");
const pool = ref && (await linked("pooler-url"));
let destination = url;
if (pool) {
  const endpoint = new URL(pool);
  if (
    !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(endpoint.hostname) ||
    endpoint.protocol !== "postgresql:" ||
    endpoint.port !== "5432" ||
    endpoint.username !== "postgres." + ref ||
    endpoint.pathname !== "/postgres"
  ) {
    throw Error("Pooler incompatível com o projeto vinculado.");
  }
  destination = endpoint;
  console.log("Pooler de sessão validado para", ref);
}
const db = new pg.Client({
  host: destination.hostname,
  port: Number(destination.port) || 5432,
  user: destination.username,
  password: decodeURIComponent(url.password),
  database: "postgres",
  ssl: {
    rejectUnauthorized: true,
    servername: destination.hostname,
    ca: [
      ...getCACertificates("default"),
      await readFile(new URL("./supabase-roots.pem", import.meta.url), "utf8"),
    ],
  },
  connectionTimeoutMillis: 8000,
});
try {
  await db.connect();
  await db.query("begin");
  await db.query(
    "set local lock_timeout='5s'; set local statement_timeout='30s'",
  );
  const {
    rows: [status],
  } = await db.query(
    "select to_regclass('auth.users') is not null as auth, exists(select from pg_publication where pubname='supabase_realtime') as realtime, to_regclass('aura_internal.migrations') is not null as tracked",
  );
  if (!status.auth || !status.realtime) throw Error("Pré-requisitos ausentes");
  const apply = process.argv.includes("--apply");
  if (apply) {
    await db.query(
      "select pg_advisory_xact_lock(hashtext('aura1000.migrations'))",
    );
    await db.query(
      "create schema if not exists aura_internal;revoke all on schema aura_internal from public,anon,authenticated;create table if not exists aura_internal.migrations(name text primary key, checksum text not null)",
    );
  }
  const known =
    apply || status.tracked
      ? (await db.query("select name,checksum from aura_internal.migrations"))
          .rows
      : [];
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = await readFile("supabase/migrations/" + file, "utf8");
    const sum = createHash("sha256").update(sql).digest("hex");
    const saved = known.find((r) => r.name === file);
    if (saved && saved.checksum !== sum) throw Error("Histórico divergente");
    if (saved) continue;
    if (!apply) {
      console.log("Pendente", file);
      continue;
    }
    if (!/^begin;[\s\S]*commit;\s*$/i.test(sql))
      throw Error("Migração sem transação");
    await db.query(sql.replace(/^begin;/i, "").replace(/commit;\s*$/i, ""));
    await db.query("insert into aura_internal.migrations values($1,$2)", [
      file,
      sum,
    ]);
  }
  if (apply) {
    const { rows } = await db.query(
      "select relname from pg_class where relnamespace='public'::regnamespace and relrowsecurity and relname in ('members','messages','spaces','roster','channels','passes','contacts','profiles','music')",
    );
    if (rows.length !== 9) throw Error("RLS incompleta");
    await db.query("notify pgrst, 'reload schema'");
  }
  await db.query("commit");
  console.log(
    apply ? "Migrações conferidas e RLS ativa." : "Conexão TLS validada.",
  );
} catch (e) {
  await db.query("rollback").catch(() => {});
  console.error(
    "Falha na verificação do banco",
    e.code ?? "confira requisitos, histórico e políticas.",
  );
  process.exitCode = 1;
} finally {
  await db.end();
}
