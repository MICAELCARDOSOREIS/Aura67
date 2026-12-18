# Backups e exportação de dados
Conforme `work/active/aura1000.md` e `docs/adr/0002-chat.md`, permitir ao usuário exportar suas conversas e estrutura de comunidade em JSON (esquema versionado v1) e Markdown, tanto no modo local (IndexedDB + localStorage) quanto no modo conectado (respeitando RLS, sem incluir segredos ou tokens de sessão).
- Fornecer script `scripts/backup.mjs` (`npm run db:backup`) para backup lógico autenticado via `DATABASE_URL` com verificação TLS estrita e checksum SHA-256 fora da pasta `out/`.
- Validar integridade de pacotes JSON exportados via Zod no domínio.
