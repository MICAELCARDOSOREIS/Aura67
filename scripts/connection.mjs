import pg from "pg";
import { getCACertificates } from "node:tls";
import { readFile } from "node:fs/promises";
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
export const db = new pg.Client({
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
