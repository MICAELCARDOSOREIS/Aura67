# Monitoramento, carga de mensagens e proteção contra abuso
Conforme `work/active/aura1000.md` e `docs/adr/0002-chat.md`:
- **Proteção contra abuso:** migração `202612170006_rate_limit.sql` impõe limite de até 15 mensagens a cada 10 segundos por `(author, room)` em janela fixa via trigger `after insert` (reenvios ignorados não contam) no PostgreSQL, com tabela `public.rate_limits` sem privilégios diretos para clientes.
- **Monitoramento:** módulo `src/infra/telemetry.ts` registra eventos estruturados de erro, latência de envio e transições de conectividade sem coletar corpo de mensagens, e-mails ou tokens. Envio externo só ocorre se `NEXT_PUBLIC_TELEMETRY_ENDPOINT` estiver definido.
- **Teste de carga de mensagens:** `tests/carga-mensagens.js` (`npm run test:load:messages`) exercita inserção e leitura de mensagens em ambiente Supabase isolado via k6.
