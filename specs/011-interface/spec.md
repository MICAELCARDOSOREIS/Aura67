# Navegação e conversa
Conforme `obsidian-mind/work/active/aura1000.md`, `obsidian-mind/brain/Regras de Engenharia.md`, `obsidian-mind/reference/Guia de Stacks e Arquiteturas.md` e `obsidian-mind/reference/Padrão de Frontend — UX e Animação.md`, preservar a interface compartilhada e validar na `develop`. Seguir o ADR 0002. A View controla foco, painéis e apresentação. Manter o envio e os rascunhos no ViewModel existente.

Aceite local em desktop e celular — localizar canais por teclado, digitar várias linhas, agrupar mensagens próximas do mesmo autor, abrir e fechar música e membros, manter configurações acessíveis e evitar rolagem horizontal da página.

## Intenções de navegação

- Adicionar servidor, adicionar canal e gerenciar comunidade têm entradas e telas separadas.
- Comunidade mostra convite no topo e primeiros passos em canal vazio. O fluxo de convite não depende da tela de configurações.
- DMs têm navegação própria, busca de amigos, nova conversa e lista de conversas. Não mostram ações de servidor, canais de voz ou configuração de comunidade.
- A chamada ativa permanece conectada ao alternar entre voz e texto; o texto aparece em primeiro plano e os controles da chamada continuam acessíveis.
