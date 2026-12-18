import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

it("isola cargos e convites entre servidores e protege a hierarquia", async () => {
  const db = new PGlite();
  const owner = crypto.randomUUID(),
    admin = crypto.randomUUID(),
    member = crypto.randomUUID(),
    guest = crypto.randomUUID(),
    blockedGuest = crypto.randomUUID();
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
      create schema auth; create table auth.users(id uuid primary key, email text unique);
      create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid')::uuid $$;
      grant usage on schema auth to authenticated;
      insert into auth.users values
        ('${owner}','owner@users.aura67.invalid'),
        ('${admin}','admin@users.aura67.invalid'),
        ('${member}','member@users.aura67.invalid'),
        ('${guest}','marina@users.aura67.invalid'),
        ('${blockedGuest}','bruno@users.aura67.invalid');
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
    const limited = (
      await db.query<{ token: string }>(
        "select create_invite($1, 1, 24) as token",
        [space],
      )
    ).rows[0].token;
    await login(guest);
    await expect(
      db.query("select create_channel($1,'fora','text',null)", [space]),
    ).rejects.toThrow(/Acesso negado/);
    await expect(
      db.query("select create_invite($1,null,null)", [space]),
    ).rejects.toThrow(/Acesso negado/);
    await expect(
      db.query("select manage_community('rename',$1,'Invadido')", [space]),
    ).rejects.toThrow(/Acesso negado/);
    await manage("join", limited);
    await login(blockedGuest);
    await expect(manage("join", limited)).rejects.toThrow(/Convite inválido/);

    await db.exec("reset role");
    await db.query(
      "insert into public.profiles(user_id,nickname) values ($1,'Marina Lima'),($2,'Bruno Costa')",
      [guest, blockedGuest],
    );
    await login(owner);
    expect(
      (
        await db.query(
          "select user_id,nickname,username from search_profiles($1)",
          ["marina"],
        )
      ).rows,
    ).toEqual([
      { user_id: guest, nickname: "Marina Lima", username: "marina" },
    ]);
    expect(
      (await db.query("select * from search_profiles($1)", ["%%"])).rows,
    ).toEqual([]);

    await change(admin, "admin");
    await login(admin);
    await db.query("select manage_community('rename',$1,'Comunidade nova')", [
      space,
    ]);
    const typedChannel = (
      await db.query<{ id: string }>(
        "select create_channel($1,'voz','voice','Conversa ao vivo') as id",
        [space],
      )
    ).rows[0].id;
    expect(
      (
        await db.query("select kind,topic from channels where id=$1", [
          typedChannel,
        ])
      ).rows,
    ).toEqual([{ kind: "voice", topic: "Conversa ao vivo" }]);
    const room = await manage("channel", space);
    const liveInput = crypto.randomUUID().replaceAll("-", "");
    await db.query(
      "insert into live_broadcasts(room,host,input_uid,playback_url) values ($1,$2,$3,$4)",
      [
        room,
        admin,
        liveInput,
        "https://customer.example/input/webRTC/play",
      ],
    );
    await login(member);
    expect(
      (await db.query("select room from live_broadcasts where room=$1", [room]))
        .rows,
    ).toEqual([{ room }]);
    expect(
      (
        await db.query(
          "delete from live_broadcasts where room=$1 returning room",
          [room],
        )
      ).rows,
    ).toEqual([]);
    await login(blockedGuest);
    expect(
      (await db.query("select room from live_broadcasts where room=$1", [room]))
        .rows,
    ).toEqual([]);
    await login(admin);
    expect(
      (
        await db.query(
          "delete from live_broadcasts where room=$1 returning room",
          [room],
        )
      ).rows,
    ).toEqual([{ room }]);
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
    await login(guest);
    await db.query("select manage_community('leave',$1)", [space]);
    await expect(
      db.query("select manage_community('leave',$1)", [space]),
    ).rejects.toThrow(/Acesso negado/);
    await login(admin);
    await expect(
      db.query("select manage_community('delete',$1)", [space]),
    ).rejects.toThrow(/Somente o proprietário/);
    await login(owner);
    await db.query("select manage_community('delete',$1)", [space]);
    await db.exec("reset role");
    expect(
      (await db.query("select id from spaces where id=$1", [space])).rows,
    ).toEqual([]);
  } finally {
    await db.close();
  }
}, 60000);
