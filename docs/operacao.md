# Ativação dos serviços

## Banco e autenticação

Use .env.local com permissão 600. DATABASE_URL é restrita aos scripts no computador de desenvolvimento. Use o endereço direto PostgreSQL com senha codificada e TLS verificável. Com a CLI vinculada, os scripts conferem o projeto e usam o pooler de sessão da CLI na porta 5432. A senha continua vindo de DATABASE_URL. Para certificados privados, configure NODE_EXTRA_CA_CERTS com a CA oficial. Nunca desabilite a validação.

1. Execute npm run db:check para validar a conexão e listar pendências. Em banco novo, npm run db:apply executa as migrações pendentes em uma transação e registra os hashes no esquema aura_internal. Em banco com migrações aplicadas manualmente, reconcilie o histórico antes. Não misture o script com outro gerenciador de migrações.
2. Para cadastro por nome, o Supabase Auth precisa aceitar senha e cadastro sem confirmação de e-mail. Confira a configuração hospedada antes de publicar. A configuração local já usa enable_confirmations = false. A mudança de confirmação afeta o projeto inteiro. Não use o e-mail como prova de identidade. Os novos identificadores internos usam o domínio reservado users.aura67.invalid, sem caixa postal ou recuperação por e-mail. Teste cadastro, saída e nova entrada em homologação. Contas antigas com senha podem informar o e-mail no campo de usuário. Migre contas antigas sem senha por um fluxo administrativo com verificação de titularidade antes da troca. O acesso aos canais originais continua dependendo de public.members. Use Sair em dispositivo compartilhado.
3. Teste duas contas, convite válido por 24 horas, troca de canal, apelido e amizade por UUID. A terceira conta deve ficar sem acesso. Valide proprietário, administrador, moderador e membro. Pedidos recebidos aparecem no botão de comunidade. Canais privados dependem de aceite.
4. A fila aceita até 50 links do YouTube. Ao abrir a fila, o player tenta acompanhar o instante de início. Relógios divergentes, bloqueio de autoplay e restrições de incorporação afetam reprodução. Fechar a fila desmonta o player. O avanço automático depende de um player ativo. A busca exige a função youtube-search configurada.

## Chamadas em canais

O build conectado usa `NEXT_PUBLIC_CALLS=true`. Cada participante confirma a entrada antes de abrir uma conexão direta WebRTC, que pode revelar IPs entre participantes. A função `call` verifica a sessão e o acesso ao canal com RLS. A autorização assinada para entrar vale 60 segundos. O Worker em `cloudflare/chamadas` limita a sala a quatro contas e encaminha apenas a sinalização. Áudio e vídeo começam desligados. Compartilhar substitui o vídeo da câmera até a parada. Teste em HTTPS ou localhost. Sem TURN, redes restritivas podem impedir a conexão.

Na instalação direta, configure `CALL_GATEWAY` com o endereço wss do Worker e use a mesma chave aleatória `CALL_SIGNING_KEY` na função e no Worker. Deixe `CF_APP_ID` ausente. O caminho opcional RealtimeKit exige provisionar aplicativo, preset de convidado e reuniões distintas por canal antes de definir `CF_ACCOUNT_ID`, `CF_APP_ID`, `CLOUDFLARE_API_TOKEN`, `CF_GUEST_PRESET` e `CALL_ROOMS`. O SDK é preparado no pré-build. O caminho RealtimeKit requer homologação separada.

## Limites e serviços adicionais

- **Cargos e moderação:** migração `202612170005_roles.sql` habilita `owner`, `admin`, `moderator` e `member` com RPCs `set_member_role` e `delete_message`.
- **Proteção contra abuso e carga:** migração `202612170006_rate_limit.sql` limita envios a 15 mensagens a cada 10 segundos por usuário/canal. Para carga de mensagens em projeto isolado, execute `npm run test:load:messages` com `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `TEST_ACCESS_TOKEN`.
- **Upload Cloudflare R2:** migração `202612170007_attachments.sql` + Edge Function `supabase/functions/upload/index.js`. O Worker em `cloudflare/anexos` recebe o vínculo FILES com o bucket privado aura67-anexos. Use a mesma `FILE_SIGNING_KEY` no Worker e na função, e defina `FILE_GATEWAY` na função. Cada autorização HMAC vale cinco minutos para um único método e objeto. O PUT exige tamanho e MIME assinados.
- **Pesquisa YouTube Data API:** Edge Function `supabase/functions/youtube-search/index.js`. Configure `YOUTUBE_API_KEY` apenas na Edge Function. A mesma função também consulta metadados por identificadores (`ids`, até 10 por chamada) para os cartões de vídeo no chat e para os títulos da fila; sem a chave, os cartões mostram o identificador e a fila segue funcional.
- **Notificações push:** migração `202612170008_push.sql` + handlers em `scripts/worker.js`. Defina `NEXT_PUBLIC_VAPID_PUBLIC_KEY` no build e mantenha `VAPID_PRIVATE_KEY` apenas no servidor.
- **Compartilhamento de tela:** requer consentimento explícito na chamada ativa (`Call.tsx`) e revogação automática ao sair.
- **Chamadas de vídeo avançadas:** configure `CF_ACCOUNT_ID`, `CF_APP_ID`, `CF_GUEST_PRESET`, `CLOUDFLARE_API_TOKEN` e `CALL_ROOMS` na Edge Function `call`. O preset de participante deve permitir entrada, publicação de áudio/vídeo/tela e inscrição em múltiplos vídeos. O cliente inicia câmera e microfone desligados e aplica cancelamento de eco, supressão de ruído e ganho automático ao áudio local; disponibilidade varia por navegador e dispositivo. A alternativa `CALL_GATEWAY`/`CALL_SIGNING_KEY` é WebRTC direto, limitada a quatro participantes, sem TURN gerenciado e com um fluxo de vídeo por emissor.
- **Broadcast público:** requer Cloudflare Stream habilitado e credencial de API com permissão `Stream Write`, mantida somente no servidor. Cada sessão deve ter entrada Live dedicada ou provisionada de forma controlada; nunca compartilhe chave RTMPS/SRT com espectadores. O player público deve usar URL de reprodução e encerrar quando o publicador parar. Teste primeiro em ambiente de homologação, pois testes com mocks não comprovam ingestão ou playback reais.
- **Backups e exportação:** exportação JSON/Markdown disponível no painel de comunidade; backup lógico do banco via `npm run db:backup` (salvo com permissão 600 e checksum SHA-256 em `backups/`).
- **Monitoramento:** `src/infra/telemetry.ts` captura erros e latência sem PII; configure `NEXT_PUBLIC_TELEMETRY_ENDPOINT` apenas se desejar envio externo. Os testes de Edge Functions e chamadas usam respostas simuladas e não substituem homologação com credenciais reais.

## Ordem de ativação

Antes de atualizar o cliente conectado, confira o projeto com `npm run db:check`. Gere a cópia com `npm run db:backup` e valide o arquivo correspondente com `sha256sum -c backups/<arquivo>.json.sha256`. A cópia lógica inclui mensagens e metadados de anexos disponíveis, sem objetos R2, contas de autenticação, convites ou assinaturas push. Mantenha-a privada. Ela não substitui um backup integral do provedor.

Aplique as migrações até 009 antes de publicar a interface. A consulta de histórico usa a relação com `attachments`. Publique as funções e os dois Workers. O Worker de anexos responde ao preflight CORS. O cliente grava mensagem e metadados em uma transação após o PUT. Se essa transação falhar ou a retenção apagar mensagens, objetos podem ficar sem referência no bucket. Monitore esses objetos antes de removê-los.

## Entrega de notificações

Use um par VAPID P-256 em base64url. Publique a chave pública em `NEXT_PUBLIC_VAPID_PUBLIC_KEY` no build e registre `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` nos segredos da função `push`. Execute `npm run push:enable` depois da migração 009 para habilitar pg_net e vincular a função ao projeto. A extensão envia um identificador de uso único. A função consulta os destinatários autorizados via claim_push, ignora autor e canais silenciados e envia avisos sem conteúdo. Entrega de melhor esforço, sem reenvio automático.

O usuário ativa notificações no painel da conta pelo navegador na versão de produção em HTTPS ou localhost. O modo de desenvolvimento e o contêiner Tauri não registram o service worker. Não publique os arquivos .env. Na hospedagem configure as variáveis públicas antes de recompilar.
