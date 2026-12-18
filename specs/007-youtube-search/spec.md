# Pesquisa de músicas pela YouTube Data API

Conforme `work/active/aura1000.md` e `docs/adr/0002-chat.md`, manter `YOUTUBE_API_KEY` estritamente no servidor por meio da Edge Function `supabase/functions/youtube-search/index.js`.

- Exigir token Bearer válido do usuário autenticado antes de consultar a YouTube Data API v3.
- Validar termos de busca (`1..80` caracteres), limitar resultados incorporáveis (`videoEmbeddable=true`, máximo 6) e aplicar cache de curta duração (60 s) para preservar cota.
- Permitir adicionar qualquer resultado diretamente à fila compartilhada do canal em `Music.tsx`.
- Manter o player montado ao fechar a fila e ao trocar de canal; mostrar um miniplayer fixo enquanto houver reprodução e continuar avançando a fila do canal que iniciou a música.
- Na mesma Edge Function, aceitar `ids` (1 a 10 identificadores de 11 caracteres) e consultar `videos?part=snippet,contentDetails`, retornando título, canal, miniatura e duração com o mesmo cache de 60 s. Sem `YOUTUBE_API_KEY`, responder 503.
- No chat, mensagens com endereços HTTPS de vídeo do YouTube (`youtu.be`, `youtube.com/watch`, `shorts`, `embed`, `live` e `music.youtube.com`) mostram um cartão de incorporação abaixo do texto, no padrão do Discord: miniatura, título (link externo), canal e duração, com botão "Tocar para todos" que adiciona o vídeo à fila compartilhada do canal e abre a fila. Endereços que não são vídeos do YouTube são ignorados, sem bloquear o envio.
- A fila exibe títulos resolvidos pelos metadados em vez de identificadores crus; sem metadados (modo local ou falha), manter o identificador como texto alternativo.
