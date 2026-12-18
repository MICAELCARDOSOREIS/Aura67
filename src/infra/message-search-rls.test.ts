import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { messageSearchPattern } from "./messageSearch";

// A busca no servidor reusa o grant de leitura e a RLS do histórico
// (202612170001_chat.sql + read_room em 202612170002_spaces.sql): membro
// encontra o termo literal, quem está fora da sala não encontra nada.
it("busca de mensagens respeita a RLS e trata o termo como literal", async () => {
  const db = new PGlite();
  try {
    const member = crypto.randomUUID(),
      outsider = crypto.randomUUID();
    await db.exec(`create role authenticated;create role anon;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${member}'),('${outsider}');
create publication supabase_realtime;`);
    for (const migration of [
      "supabase/migrations/202612170001_chat.sql",
      "supabase/migrations/202612170002_spaces.sql",
    ])
      await db.exec(readFileSync(migration, "utf8"));
    const as = (id: string) =>
      db.exec(`set role authenticated;set test.uid='${id}'`);
    const rpc = async (op: string, target: string | null = null) =>
      (
        await db.query<{ result: string }>(
          "select manage_space($1,'Aurora',$2) as result",
          [op, target],
        )
      ).rows[0].result;
    await as(member);
    const space = await rpc("create"),
      room = await rpc("channel", space);
    for (const body of ["100% pronto", "1000 pronto", "outro assunto"])
      await db.query(
        "insert into messages(id,room,body) values(gen_random_uuid(),$1,$2)",
        [room, body],
      );
    const search = async (term: string) =>
      (
        await db.query<{ body: string }>(
          `select body from messages
           where room=$1 and body ~* $2
           order by created desc, id desc limit 100`,
          [room, messageSearchPattern(term)],
        )
      ).rows.map((row) => row.body);
    expect(await search("100% PRONTO")).toEqual(["100% pronto"]);
    expect(await search("pronto")).toHaveLength(2);
    await as(outsider);
    expect(await search("pronto")).toEqual([]);
  } finally {
    await db.close();
  }
}, 45000);
