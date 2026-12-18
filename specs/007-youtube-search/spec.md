# Pesquisa de músicas pela YouTube Data API
Conforme `work/active/aura1000.md` e `docs/adr/0002-chat.md`, manter `YOUTUBE_API_KEY` estritamente no servidor por meio da Edge Function `supabase/functions/youtube-search/index.js`.
- Exigir token Bearer válido do usuário autenticado antes de consultar a YouTube Data API v3.
- Validar termos de busca (`1..80` caracteres), limitar resultados incorporáveis (`videoEmbeddable=true`, máximo 6) e aplicar cache de curta duração (60 s) para preservar cota.
- Permitir adicionar qualquer resultado diretamente à fila compartilhada do canal em `Music.tsx`.
- Manter o player montado ao fechar a fila e ao trocar de canal; mostrar um miniplayer fixo enquanto houver reprodução e continuar avançando a fila do canal que iniciou a música.
