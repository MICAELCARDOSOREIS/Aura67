# aura67

Comunidades, mensagens e fila de música em desenvolvimento. Veja [ativação e limites](docs/operacao.md). Next.js, React, TypeScript, Tailwind, Motion, botão adaptado do padrão shadcn/ui com CVA, Zustand, TanStack Query e Zod. Veja a especificação em specs/001-chat e os ADRs em docs/adr.

## Executar

Com Node 24, use `npm ci --ignore-scripts` e `npm run dev`. Abra http://localhost:3000. Sem configuração, as mensagens ficam no IndexedDB da origem e o BroadcastChannel avisa outras abas do mesmo navegador. Não há comunicação entre computadores nesse modo. A lista exibe até 100 mensagens por canal.

## Configurar a comunidade privada

Em projeto Supabase de teste, siga docs/operacao.md para aplicar as migrações. Insira em public.members(user_id) os UUIDs autorizados a acessar os três canais originais. Configure o modelo de e-mail Magic Link com {{ .Token }} para digitação do código no app. Copie .env.example para .env.local e preencha URL e chave publicável. Para migrações locais, configure também DATABASE_URL. Nunca coloque service_role ou segredos no cliente. Refaça o build após alterações.

O adaptador usa Postgres Changes e consulta periódica de 30 segundos. Para homologação, use duas contas autorizadas e uma sem acesso. Verifique envio, queda e retorno de conexão, reenvio, isolamento de canais e saída da conta. PGlite testa a migração com auth.uid() de teste e não valida a infraestrutura Supabase.

## Web e Windows

`npm run build` gera out/ para hospedagem estática HTTPS na Vercel e para inclusão no aplicativo. O manifesto inclui ícones de 192 e 512 px. Após a primeira carga completa e a ativação do service worker, a interface pode reabrir sem rede. Apenas o modo local permite ler e enviar mensagens offline. Serviços com chaves privadas devem executar fora do pacote estático.

No Windows x64 com Rust MSVC, Build Tools C++, WebView2 e Node, instale a CLI com `cargo install tauri-cli --version "^2" --locked`. Rode `cargo tauri dev` ou `cargo tauri build --bundles nsis`. O instalador por usuário fica em src-tauri/target/release/bundle/nsis/. A CI guarda o artefato aura67-windows-x64 após testes. Configure as duas variáveis públicas do Supabase em Actions Variables para builds conectados. O aplicativo usa armazenamento separado do navegador. Nenhuma permissão de shell ou arquivos foi solicitada.

## Identidade aura67

O nome e o identificador Tauri mudaram para aura67 (`app.aura67.desktop`). O Windows poderá tratar essa versão como um aplicativo separado da instalação aura1000; não há migração automática dessa instalação nem de seus dados. Os nomes de armazenamento, cache e integração Supabase existentes permanecem estáveis para preservar dados e conexões.

Antes de distribuir, testar em Windows limpo, verificar CSP, login, atualização e desinstalação, assinar o binário e o instalador. A CI de validação gera um artefato. O fluxo de publicação é acionado por tags.

## Verificar

- `npm test` executa Vitest e PGlite. `npm run typecheck` valida os tipos.
- Após build local sem variáveis e `npx playwright install chromium`, rode `npm run test:e2e` com Python 3 disponível.
- Para carga da página estática, sirva out com `python3 -m http.server 4173 --bind 127.0.0.1 --directory out` e rode `k6 run tests/carga.js`. A carga de mensagens ainda exige ambiente isolado.

## Próximas etapas

1. Validar o fluxo conectado, testar os quatro cargos e a recuperação de sessão com contas reais.
2. Validar chamadas em redes distintas, incluindo captura de tela física, e entrega push nos navegadores de destino. Veja a configuração dos Workers e das funções em docs/operacao.md.
3. Medir carga de mensagens, validar o destino da telemetria e a acessibilidade manual, empacotar e assinar Windows e implantar na Vercel.

## Retenção e backup

- O modo local mantém no máximo 100 mensagens por canal no IndexedDB.
- O modo remoto mantém no máximo 100 mensagens por canal por meio da migração `202612170004_retention.sql`.
- Não há ainda janela temporal de retenção: mensagens antigas são removidas por limite de quantidade após novos envios.
- A exportação de conversas em JSON e Markdown está disponível no painel de comunidade; para backup lógico autenticado do PostgreSQL com checksum SHA-256, use `npm run db:backup`.

## Reconexão

As consultas remotas são invalidadas ao retornar o evento `online` do navegador. Enquanto offline, a interface informa a indisponibilidade sem interromper o modo local.

## Vercel

O projeto já usa exportação estática em `out/`. Conecte o repositório à Vercel, execute `npm ci --ignore-scripts` e `npm run build` e mantenha o diretório `out`. A configuração está em `vercel.json`.

## Distribuição pública no Windows

Uma tag `v*` inicia a publicação NSIS por GitHub Actions. Configure `TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` como secrets e as duas variáveis públicas do Supabase. O workflow está em `.github/workflows/release.yml`.

O instalador é por usuário e gera artefatos de atualização, mas a URL pública de releases e a chave pública correspondente ainda precisam ser vinculadas ao repositório remoto antes do primeiro lançamento. Não publique sem assinar.

## Referências
[Next PWA](https://nextjs.org/docs/app/guides/progressive-web-apps) · [Tauri e Next](https://v2.tauri.app/start/frontend/nextjs/) · [Windows NSIS](https://v2.tauri.app/distribute/windows-installer/) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Realtime](https://supabase.com/docs/guides/realtime/postgres-changes)
