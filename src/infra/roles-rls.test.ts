import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

it("isola cargos e convites entre servidores e protege a hierarquia", async () => {
  const db = new PGlite();
  const owner = crypto.randomUUID(),
    admin = crypto.randomUUID(),
    member = crypto.randomUUID();
  const login = (id: string) =>
    db.exec(`set role authenticated;set test.uid='${id}'`);
  const manage = async (op: string, target: string | null = null) =>
    (
      await db.query<{ id: string }>(
        "select manage_space($1,'Teste',$2) as id",
        [op, target],
      )
    ).rows[0].id;
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
      grant usage on schema auth to authenticated;
      insert into auth.users values ('${owner}'),('${admin}'),('${member}');
      create publication supabase_realtime;`);
    for (const file of readdirSync("supabase/migrations")
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    await login(owner);
    const space = await manage("create");
    const change = (id: string, role: string) =>
      db.query("select set_member_role($1,$2,$3)", [space, id, role]);
    const invite = await manage("invite", space);
    const second = await manage("invite", space);
    await login(admin);
    await manage("create");
    await expect(manage("invite", space)).rejects.toThrow(/Acesso negado/);
    await expect(manage("channel", space)).rejects.toThrow(/Acesso negado/);
    expect(
      (await db.query("select * from roster where space_id=$1", [space])).rows,
    ).toEqual([]);
    await manage("join", invite);
    await login(member);
    await manage("join", second);
    await login(owner);
    await change(admin, "admin");
    await login(admin);
    const room = await manage("channel", space);
    await expect(change(member, "admin")).rejects.toThrow();
    await expect(change(owner, "member")).rejects.toThrow();
    await expect(change(admin, "member")).rejects.toThrow();
    await change(member, "moderator");
    await login(member);
    await expect(manage("invite", space)).rejects.toThrow();
    await expect(change(admin, "member")).rejects.toThrow();
    expect(
      (await db.query("select role from roster where user_id=auth.uid()")).rows,
    ).toEqual([{ role: "moderator" }]);
    await login(owner);
    const id = crypto.randomUUID();
    const send = (key: string) =>
      db.query(
        "insert into messages(id,room,body) values($1,$2,'teste') on conflict do nothing",
        [key, room],
      );
    await send(id);
    await send(id);
    for (let i = 1; i < 15; i++) await send(crypto.randomUUID());
    await expect(send(crypto.randomUUID())).rejects.toThrow(/Limite de envio/);
    const ticket = crypto.randomUUID();
    await expect(
      db.query("select * from claim_push($1)", [ticket]),
    ).rejects.toThrow(/permission denied/);
    await db.exec(`reset role;
      insert into public.push_subscriptions(user_id,endpoint,p256dh,auth,muted_rooms) values
        ('${owner}','autor','x','x','{}'),
        ('${admin}','silenciado','x','x',array['${room}']),
        ('${member}','destinatario','x','x','{}');
      insert into aura_internal.push_events(ticket,message_id) values ('${ticket}','${id}');
      set role service_role;`);
    const claim = async () =>
      (await db.query("select endpoint from claim_push($1)", [ticket])).rows;
    expect(await claim()).toEqual([{ endpoint: "destinatario" }]);
    expect(await claim()).toEqual([]);
    await login(member);
    await db.query("select delete_message($1)", [id]);
    expect(
      (await db.query("select id from messages where id=$1", [id])).rows,
    ).toEqual([]);
    await db.exec(
      "reset role; update rate_limits set window_start=now()-interval '11 seconds'",
    );
    await login(owner);
    await send(crypto.randomUUID());
  } finally {
    await db.close();
  }
}, 30000);
