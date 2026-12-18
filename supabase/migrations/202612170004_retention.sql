begin;

create or replace function public.prune_room_messages()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.messages
  where id in (
    select id
    from public.messages
    where room = new.room
    order by created desc, id desc
    offset 100
  );
  return new;
end $$;

create trigger prune_room_messages_after_insert
after insert on public.messages
for each row execute function public.prune_room_messages();

commit;
