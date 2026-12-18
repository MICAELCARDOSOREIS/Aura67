# Upload de arquivos pelo Cloudflare R2
Conforme `work/active/aura1000.md` e `docs/adr/0002-chat.md`, manter credenciais do Cloudflare R2 exclusivamente na Edge Function `supabase/functions/upload/index.js`.
- Tipos permitidos: `image/png`, `image/jpeg`, `image/webp`, `image/gif`, `application/pdf`, `text/plain`.
- Tamanho máximo: 10 MB (`10_485_760` bytes), validado no domínio, na Edge Function e na constraint da tabela `public.attachments`.
- A Edge Function valida autenticação e acesso ao canal e emite URL pré-assinada AWS SigV4 (PUT para envio ou GET para download) com validade de 5 minutos.
- Metadados ficam em `public.attachments` protegidos por RLS e vinculados à mensagem (`on delete cascade`).
