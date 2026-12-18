# 0003 — Chamadas, arquivos e notificações

Aceita. Conforme work/active/aura1000.md e ADR 0002, preservar a exportação estática e manter segredos nos serviços. A conta disponível permite Workers e R2. O RealtimeKit requer uma autorização adicional.

Usar WebRTC direto com sinalização por Durable Object e autorização assinada por canal. A sala comporta quatro participantes. A conexão pode revelar endereços IP e falhar em redes que exigem TURN. Manter o consentimento explícito antes da entrada e da captura. Conservar RealtimeKit como alternativa opcional.

Para R2, preferir um Worker vinculado ao bucket com links HMAC de cinco minutos. O modo SigV4 continua disponível para instalações com credenciais S3. Para push, pg_net dispara um evento de uso único após a transação. A função envia avisos genéricos somente a assinantes autorizados.
