import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("PostgreSQL limita leitura, autoria e gravação aos membros e deduplica reenvio", async () => {
  const db = new PGlite();
  try {
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    await db.exec(`create role authenticated;create role anon;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${a}'),('${b}');
create publication supabase_realtime;`);
    await db.exec(
      readFileSync("supabase/migrations/202612170001_chat.sql", "utf8"),
    );
    await db.exec(
      `insert into members values ('${a}');set role authenticated;set test.uid='${a}'`,
    );
    const write = `insert into messages(id,room,body) values ('${crypto.randomUUID()}','geral','oi') on conflict do nothing`;
    await db.exec(write);
    await db.exec(write);
    expect((await db.query("select author from messages")).rows).toEqual([
      { author: a },
    ]);
    await expect(
      db.exec(
        `insert into messages(id,room,body,author) values (gen_random_uuid(),'geral','oi','${b}')`,
      ),
    ).rejects.toThrow(/permission denied/);
    await db.exec(`set test.uid='${b}'`);
    expect((await db.query("select * from messages")).rows).toEqual([]);
    await expect(
      db.exec(
        "insert into messages(id,room,body) values(gen_random_uuid(),'geral','oi')",
      ),
    ).rejects.toThrow(/row-level security/);
  } finally {
    await db.close();
  }
}, 30000);
