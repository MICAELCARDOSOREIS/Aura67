begin;

-- Live sem Cloudflare Stream (custo): a mídia usa a chamada do canal
-- (RealtimeKit ou WebRTC direto) e live_broadcasts vira só presença:
-- quem está ao vivo, desde quando, com heartbeat. Migração não destrutiva:
-- nenhum dado é apagado; as colunas do Stream viram opcionais e ficam
-- como histórico para registros antigos.
alter table public.live_broadcasts
  alter column input_uid drop not null,
  alter column playback_url drop not null;

alter table public.live_broadcasts
  add column if not exists host_name text
    check (host_name is null or char_length(host_name) between 1 and 60),
  add column if not exists started_at timestamptz not null default now();

-- O cliente anuncia a própria live direto na tabela (RLS já limita a
-- host = auth.uid() e ao acesso ao canal); heartbeat segue só no campo.
grant insert(room, host, host_name, started_at, heartbeat_at)
  on public.live_broadcasts to authenticated;
grant update(heartbeat_at, host_name) on public.live_broadcasts to authenticated;

commit;
