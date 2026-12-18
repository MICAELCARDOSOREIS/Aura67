# 0003 — Chamadas, arquivos e notificações

Aceita. Conforme work/active/aura1000.md e ADR 0002, preservar a exportação estática e manter segredos nos serviços. A conta disponível permite Workers e R2. A autorização para usar RealtimeKit foi concedida.

Usar RealtimeKit como caminho padrão para chamadas conectadas: permite receber vídeos de múltiplos participantes e fornece infraestrutura gerenciada de mídia. Aplicar processamento local de áudio (cancelamento de eco, supressão de ruído e ganho automático), sem ligar microfone ou câmera por padrão. O modo WebRTC direto com sinalização por Durable Object permanece como fallback explícito para instalações que o configurarem; ele comporta quatro participantes, um fluxo de vídeo por participante, pode revelar endereços IP e falhar em redes que exigem TURN.

Para público amplo, usar Cloudflare Stream Live como broadcast separado da chamada interativa. A autorização e os segredos de ingestão ficam no servidor; espectadores recebem apenas reprodução. O modo requer produto Stream habilitado e credenciais de API com permissão Stream Write. Não reutilizar o limite de participantes da sala como limite de audiência. Manter consentimento explícito antes da entrada e da captura.

Para R2, preferir um Worker vinculado ao bucket com links HMAC de cinco minutos. O modo SigV4 continua disponível para instalações com credenciais S3. Para push, pg_net dispara um evento de uso único após a transação. A função envia avisos genéricos somente a assinantes autorizados.
