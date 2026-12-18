# Compartilhamento de tela com consentimento
Conforme `work/active/aura1000.md`, `docs/adr/0002-chat.md` e `docs/operacao.md`:
- Câmera, microfone e compartilhamento de tela começam sempre desligados ao entrar em uma chamada.
- O compartilhamento de tela exige transição explícita de consentimento (`idle` → `awaiting_consent` → `sharing`) na sessão atual, informando claramente que a janela/tela escolhida ficará visível para todos os participantes do canal.
- O usuário pode revogar o compartilhamento a qualquer momento com um clique ("Parar compartilhamento"); fechar ou sair da chamada revoga automaticamente o consentimento e encerra a captura.

## Modos de chamada
Seguir work/active/aura1000.md e ADR 0002. Selecionar tela, jogo ou vídeo antes de entrar. Tela e jogo pedem confirmação adicional. Na conexão direta, Go Live prioriza movimento e sugere a janela do jogo, sem capturar áudio do sistema. O navegador mantém o seletor de origem. A câmera permanece opcional.
