# Notificações push
Conforme `work/active/aura1000.md`, `docs/adr/0002-chat.md` e `specs/003-offline/spec.md`:
- Persistir assinaturas Web Push por usuário em `public.push_subscriptions` com RLS restrito a `user_id = auth.uid()`.
- Usar apenas a chave pública VAPID no cliente (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`); manter `VAPID_PRIVATE_KEY` exclusivamente no servidor.
- Adicionar eventos `push` e `notificationclick` em `scripts/worker.js` exibindo aviso genérico sem expor o conteúdo das mensagens no payload.
- Oferecer ativação/desativação explícita (opt-in) no painel de comunidade.
