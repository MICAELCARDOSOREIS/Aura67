# aura1000

Primeiro incremento de comunicação por texto. Next.js, React, TypeScript, Tailwind, Motion, botão adaptado do padrão shadcn/ui com CVA, Zustand, TanStack Query e Zod. Veja a especificação em specs/001-chat e os ADRs em docs/adr.

## Executar

Com Node 24, use `npm ci --ignore-scripts` e `npm run dev`. Abra http://localhost:3000. Sem configuração, as mensagens ficam no IndexedDB da origem e o BroadcastChannel avisa outras abas do mesmo navegador. Não há comunicação entre computadores nesse modo. A lista exibe até 100 mensagens por canal. A retenção no disco ainda não tem limite.

## Configurar a comunidade privada

Em projeto Supabase de teste, aplique a migração de supabase/migrations uma vez. Cadastre as contas pelo painel e insira os UUIDs autorizados em public.members(user_id). Configure o modelo de e-mail Magic Link com {{ .Token }} para digitação do código no app. Copie .env.example para .env.local e preencha URL e chave publicável. Nunca coloque service_role ou segredos no cliente. Refaça o build após alterações.

O adaptador usa Postgres Changes e consulta periódica de 30 segundos. Para homologação, use duas contas autorizadas e uma sem acesso. Verifique envio, queda e retorno de conexão, reenvio, isolamento de canais e saída da conta. PGlite testa a migração com auth.uid() de teste e não valida a infraestrutura Supabase.

## Web e Windows

`npm run build` gera out/ para hospedagem estática HTTPS na Vercel e para inclusão no aplicativo. O manifesto inclui ícones de 192 e 512 px. Sem garantia de abertura offline. Serviços com chaves privadas devem executar fora do pacote estático.

No Windows x64 com Rust MSVC, Build Tools C++, WebView2 e Node, instale a CLI com `cargo install tauri-cli --version "^2" --locked`. Rode `cargo tauri dev` ou `cargo tauri build --bundles nsis`. O instalador por usuário fica em src-tauri/target/release/bundle/nsis/. A CI guarda o artefato aura1000-windows-x64 após testes. Configure as duas variáveis públicas do Supabase em Actions Variables para builds conectados. O aplicativo usa armazenamento separado do navegador. Nenhuma permissão de shell ou arquivos foi solicitada.

Antes de distribuir, versionar Cargo.lock gerado, testar em Windows limpo, verificar CSP, login, atualização e desinstalação, assinar o binário e o instalador. O fluxo atual não publica releases.

## Verificar

- `npm test` executa Vitest e PGlite. `npm run typecheck` valida os tipos.
- Após build local sem variáveis e `npx playwright install chromium`, rode `npm run test:e2e` com Python 3 disponível.
- Para carga da página estática, sirva out com `python3 -m http.server 4173 --bind 127.0.0.1 --directory out` e rode `k6 run tests/carga.js`. A carga de mensagens ainda exige ambiente isolado.

## Próximas etapas

1. Homologar Auth e Realtime, corrigir recuperação de rascunhos, adicionar servidores, canais dinâmicos, cargos, convites, perfis, amigos, mensagens privadas e notificações.
2. Implementar backend seguro para Cloudflare RealtimeKit, consentimento revogável na gravação e compartilhamento, qualidade adaptativa e R2. Testar permissões de mídia no WebView2 e navegador.
3. Sincronizar fila pelo YouTube IFrame e Data API. Medir demanda para Upstash, retentativas persistentes e DLQ.
4. Integrar Sentry e OpenTelemetry com remoção de conteúdo privado, testes de carga de chat, acessibilidade, assinatura Windows e implantação Vercel.

## Referências
[Next PWA](https://nextjs.org/docs/app/guides/progressive-web-apps) · [Tauri e Next](https://v2.tauri.app/start/frontend/nextjs/) · [Windows NSIS](https://v2.tauri.app/distribute/windows-installer/) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Realtime](https://supabase.com/docs/guides/realtime/postgres-changes)
