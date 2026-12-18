import { db } from "./connection.mjs";
const endpoint = new URL(
  "/functions/v1/push",
  process.env.NEXT_PUBLIC_SUPABASE_URL,
);
try {
  await db.connect();
  await db.query("begin");
  await db.query("create extension if not exists pg_net");
  await db.query(
    "insert into aura_internal.push_config(endpoint) values($1) on conflict(singleton) do update set endpoint=excluded.endpoint",
    [endpoint.href],
  );
  await db.query("commit");
  console.log("Entrega Web Push configurada.");
} finally {
  await db.end();
}
