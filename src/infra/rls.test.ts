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
    // Integração de comunidades
    const c = crypto.randomUUID();
    await db.exec(`reset role;insert into auth.users values ('${c}')`);
    await db.exec(
      readFileSync("supabase/migrations/202612170002_spaces.sql", "utf8"),
    );
    const as = async (id: string) =>
      db.exec(`set role authenticated;set test.uid='${id}'`);
    const rpc = async (op: string, target: string | null = null) =>
      (
        await db.query<{ result: string }>(
          "select manage_space($1,'Aurora',$2) as result",
          [op, target],
        )
      ).rows[0].result;
    const post = async (room: string) =>
      db.query(
        "insert into messages(id,room,body) values(gen_random_uuid(),$1,'segredo')",
        [room],
      );
    const read = async (room: string) =>
      (await db.query("select * from messages where room=$1", [room])).rows
        .length;
    await as(a);
    const space = await rpc("create"),
      room = await rpc("channel", space),
      token = await rpc("invite", space);
    await post(room);
    await rpc("request", b);
    await expect(rpc("accept", b)).rejects.toThrow();
    await as(b);
    expect(await read(room)).toBe(0);
    await expect(post(room)).rejects.toThrow();
    await rpc("join", token);
    expect(await read(room)).toBe(1);
    await expect(rpc("invite", space)).rejects.toThrow();
    await expect(rpc("channel", space)).rejects.toThrow();
    const dm = await rpc("accept", a);
    await post(dm);
    await as(a);
    expect(await read(dm)).toBe(1);
    await as(c);
    await expect(rpc("join", token)).rejects.toThrow();
    expect(await read(dm)).toBe(0);
    await expect(post(dm)).rejects.toThrow();
    expect(await read(room)).toBe(0);
    // Fila compartilhada
    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612170003_music.sql", "utf8"),
    );
    const add = () => db.query("select playlist($1,'abc12345678')", [room]);
    await as(c);
    await expect(add()).rejects.toThrow(/Acesso negado/);
    await as(a);
    await add();
    await add();
    await as(b);
    await db.query("select playlist($1,null,0)", [room]);
    await db.query("select playlist($1,null,0)", [room]);
    expect(
      (await db.query("select revision,cardinality(videos) as size from music"))
        .rows,
    ).toEqual([{ revision: 1, size: 1 }]);
    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612170004_retention.sql", "utf8"),
    );
    await as(a);
    await db.exec(
      `insert into messages(id,room,body)
       select gen_random_uuid(),'geral',generate_series(1,101)::text`,
    );
    expect(
      (await db.query("select count(*)::int as size from messages where room='geral'"))
        .rows,
    ).toEqual([{ size: 100 }]);
    await as(c);
    expect((await db.query("select * from music")).rows).toEqual([]);

    // Cargos e permissões avançadas (202612170005_roles.sql)
    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612170005_roles.sql", "utf8"),
    );
    await as(a);
    await db.query("select set_member_role($1, $2, 'admin')", [space, b]);
    const inviteForC = await rpc("invite", space);
    await as(c);
    await rpc("join", inviteForC);
    await as(b);
    const adminChannel = (
      await db.query<{ result: string }>(
        "select manage_space('channel','Moderacao',$1) as result",
        [space],
      )
    ).rows[0].result;
    expect(adminChannel).toBeTruthy();
    await db.query("select set_member_role($1, $2, 'moderator')", [space, c]);
    await expect(
      db.query("select set_member_role($1, $2, 'admin')", [space, c]),
    ).rejects.toThrow(/Permissão insuficiente/);
    await expect(
      db.query("select set_member_role($1, $2, 'member')", [space, a]),
    ).rejects.toThrow(/proprietário/);

    // Moderação de mensagens pelo moderador
    await as(a);
    const modMsgId = crypto.randomUUID();
    await db.query("insert into messages(id,room,body) values($1,$2,'apagar')", [
      modMsgId,
      room,
    ]);
    await as(c);
    await db.query("select delete_message($1)", [modMsgId]);
    expect(
      (await db.query("select * from messages where id=$1", [modMsgId])).rows,
    ).toEqual([]);

    // Rate limit anti-abuso (202612170006_rate_limit.sql)
    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612170006_rate_limit.sql", "utf8"),
    );
    await as(a);
    for (let i = 0; i < 15; i++) {
      await db.query("insert into messages(id,room,body) values(gen_random_uuid(),$1,$2)", [
        adminChannel,
        `burst-${i}`,
      ]);
    }
    await expect(
      db.query("insert into messages(id,room,body) values(gen_random_uuid(),$1,'burst-16')", [
        adminChannel,
      ]),
    ).rejects.toThrow(/Limite de envio excedido/);

    // Anexos R2 (202612170007_attachments.sql)
    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612170007_attachments.sql", "utf8"),
    );
    await as(a);
    const attach = (key: string) => db.query(
      "select send_attachment(gen_random_uuid(),$1,'Arquivo',$2,'doc.pdf','application/pdf',1024)",
      [room,key],
    );
    const before = await read(room);
    await expect(attach(`${room}/${b}/arquivo`)).rejects.toThrow();
    expect(await read(room)).toBe(before);
    await attach(`${room}/${a}/arquivo`);
    expect(
      (await db.query("select filename from attachments where room=$1", [room])).rows,
    ).toEqual([{ filename: "doc.pdf" }]);

    // Notificações push (202612170008_push.sql)
    await db.exec("reset role");
    await db.exec(
      readFileSync("supabase/migrations/202612170008_push.sql", "utf8"),
    );
    await as(a);
    await db.query(
      "insert into push_subscriptions(endpoint,p256dh,auth) values('https://push.test/a','p1','a1')",
    );
    await as(b);
    expect((await db.query("select * from push_subscriptions")).rows).toEqual([]);
    await db.exec("reset role");
    await db.exec(readFileSync("supabase/migrations/202612180001_social.sql","utf8"));
    await as(a);
    await post(room);
    const mid=(await db.query<{id:string}>("select id from messages where room=$1 and author=auth.uid() limit 1",[room])).rows[0].id;
    const change=(body:string|null)=>db.query("select change_message($1,$2,$3)",[mid,body,body?null:"👍"]);
    await change("revista");
    await as(b);
    await expect(change("indevida")).rejects.toThrow();
    await change(null);
    expect((await db.query("select body,edited,reactions from messages where id=$1",[mid])).rows).toEqual([{body:"revista",edited:true,reactions:{[b]:"👍"}}]);
    await change(null);
    expect((await db.query("select reactions from messages where id=$1",[mid])).rows).toEqual([{reactions:{}}]);
    await as(crypto.randomUUID());
    await expect(change(null)).rejects.toThrow();
  } finally {
    await db.close();
  }
}, 45000);
