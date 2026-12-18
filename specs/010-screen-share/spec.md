# Compartilhamento de tela com consentimento
Conforme `obsidian-mind/work/active/aura1000.md`, `docs/adr/0002-chat.md`, `docs/operacao.md` e `obsidian-mind/reference/Padrão de Frontend — UX e Animação.md`:
- Câmera, microfone e compartilhamento de tela começam sempre desligados ao entrar em uma chamada.
- O compartilhamento de tela exige transição explícita de consentimento (`idle` → `awaiting_consent` → `sharing`) na sessão atual, informando claramente que a janela/tela escolhida ficará visível para todos os participantes do canal.
- O usuário pode revogar o compartilhamento a qualquer momento com um clique ("Parar compartilhamento"); fechar ou sair da chamada revoga automaticamente o consentimento e encerra a captura.
- Durante a transmissão, o cabeçalho identifica "Jogo ao vivo" ou "Tela compartilhada", mostra a origem quando o navegador fornece o nome e informa que áudio do sistema não está sendo enviado.
- A chamada mostra quantos outros participantes estão presentes e o estado da conexão direta (conectando, ativa ou reconectando).
- Durante uma chamada ativa, a janela deve priorizar o palco de vídeo em área ampla, manter controles acessíveis e ajustar a mídia inteira sem cortes, em desktop e celular.
- Na conexão direta, durante uma transmissão o usuário pode limitar a qualidade a 480p, 720p ou 1080p e definir o máximo de 15, 30 ou 60 FPS; o navegador e a rede podem entregar menos que o limite escolhido.

## Modos de chamada
Seguir work/active/aura1000.md e ADR 0002. Selecionar tela, jogo ou vídeo antes de entrar. Tela e jogo pedem confirmação adicional. Na conexão direta, Go Live prioriza movimento e sugere a janela do jogo, sem capturar áudio do sistema. O navegador mantém o seletor de origem. A câmera permanece opcional.

## Chamadas avançadas
- O modo RealtimeKit deve renderizar os vídeos recebidos de vários participantes simultaneamente, com seleção de participantes e layout responsivo; a chamada WebRTC direta permanece limitada a quatro participantes e um vídeo enviado por pessoa.
- Câmera e microfone continuam desligados inicialmente. Quando o microfone for ligado, habilitar cancelamento de eco, supressão de ruído e controle automático de ganho, sem ligar o microfone automaticamente. O processamento ocorre no dispositivo do participante; indisponibilidade ou falha deve ser comunicada e não impedir a chamada.
- Os controles avançados devem indicar o estado ativo do processamento de áudio. A compatibilidade depende do navegador/dispositivo e não deve ser rotulada como Krisp, salvo integração explícita com Krisp.
- A live usa a chamada do canal, sem serviço pago de broadcast: o anfitrião publica tela/jogo e a audiência entra somente-recepção (sem publicar áudio/vídeo), sem ocupar vaga de participante. Com RealtimeKit (SFU) a audiência escala muito além da malha direta; no mesh o teto é 4 publicadores + 12 espectadores, com qualidade adaptativa do anfitrião e mensagem amigável quando a sala enche. A presença (anfitrião, início, heartbeat) fica em live_broadcasts.
- A transmissão ampla exige consentimento explícito, indicação clara de ao vivo/encerrado e ação para encerrar; a saída da chamada ou revogação do consentimento encerra a publicação quando o cliente for o publicador.

- A chamada ocupa a área principal enquanto a pessoa está no canal de voz. Ao abrir um canal de texto, o histórico volta à área principal e a chamada continua em um miniplayer fixo com canal, microfone e saída. A navegação pelo logo não recarrega a página nem encerra uma chamada; qualquer ação de saída da chamada pede confirmação quando houver captura ou mídia ativa. Voltar ao canal de voz restaura o palco. No modo direto, selecionar um vídeo alterna entre destaque com miniaturas e grade. Câmera e voz são opcionais. O RealtimeKit mantém seus controles de mídia.
- Sem vídeo recebido, a prévia mostra avatar, nome e estado da câmera ou da permissão. Uma única pessoa não ocupa um palco de vídeo vazio em tela cheia.
