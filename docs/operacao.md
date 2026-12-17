# Ativação dos serviços

## Banco e autenticação
Use .env.local com permissão 600. DATABASE_URL é restrita aos scripts no computador de desenvolvimento. Use o endereço direto PostgreSQL com senha codificada e TLS verificável. Com a CLI vinculada, os scripts conferem o projeto e usam o pooler de sessão da CLI na porta 5432. A senha continua vindo de DATABASE_URL. Para certificados privados, configure NODE_EXTRA_CA_CERTS com a CA oficial. Nunca desabilite a validação.

1. Execute npm run db:check para validar a conexão e listar pendências. Em banco novo, npm run db:apply executa as três migrações em uma transação e registra os hashes no esquema aura_internal. Em banco com migrações aplicadas manualmente, reconcilie o histórico antes. Não misture o script com outro gerenciador de migrações.
2. Habilite OTP por e-mail com {{ .Token }} no modelo. Se o cadastro estiver liberado, novos usuários podem criar servidores próprios. O acesso aos canais originais depende de public.members. O cadastro não concede esse acesso.
3. Teste duas contas, convite válido por 24 horas, troca de canal, apelido e amizade por UUID. A terceira conta deve ficar sem acesso. Cargos atuais são proprietário e membro. Pedidos recebidos aparecem no botão de comunidade. Canais privados dependem de aceite.
4. A fila aceita até 50 links do YouTube. Ao abrir a fila, o player tenta acompanhar o instante de início. Relógios divergentes, bloqueio de autoplay e restrições de incorporação afetam reprodução. Fechar a fila desmonta o player. O avanço automático depende de um player ativo. Sem pesquisa via Data API.

## Voz e vídeo em homologação
A função supabase/functions/call valida usuário e canal com o token do usuário. Ela atende canais identificados por UUID. A configuração exige uma reunião exclusiva por canal, sem gravação automática. Crie um preset de participante sem privilégios administrativos e sem permissão de gravar. Mantenha compartilhamento desabilitado até concluir o fluxo de consentimento.

Configure CF_ACCOUNT_ID, CF_APP_ID, CLOUDFLARE_API_TOKEN, CF_GUEST_PRESET e CALL_ROOMS nos segredos da Edge Function. CALL_ROOMS é um objeto JSON que associa UUID de canal a ID de reunião. Publique a função call no projeto correspondente. Nunca coloque essas variáveis no cliente.

Instale @cloudflare/realtimekit e @cloudflare/realtimekit-ui com versões fixas. Execute npm run calls:prepare e confira o carregamento dos módulos antes de habilitar NEXT_PUBLIC_CALLS=true e recompilar. Validar primeiro em HTTPS no navegador, incluindo câmera e microfone inicialmente desligados, saída e nova entrada. No Windows a CSP requer revisão dos domínios de mídia. SDK indisponível no ambiente inicial. A integração não foi homologada.

## Limites
Não há gravação, upload R2, política adaptativa de mídia validada, notificações push ou instrumentação Sentry e OpenTelemetry. Antes da produção, implementar limites de uso, medir latência e validar cadastro, controle de abuso e revogação de sessões. Os testes de chamada usam respostas simuladas e não comprovam conectividade real.
