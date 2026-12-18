# Comunidades e conversas privadas
Segundo `obsidian-mind/work/active/aura1000.md`, `obsidian-mind/reference/Guia de Stacks e Arquiteturas.md` e o ADR 0002, preservar exportação estática e separar View, ViewModel, casos de uso e infraestrutura. Manter canais originais, criar comunidades com canal geral, aplicar permissões no servidor e permitir mensagens diretas apenas após aceite de amizade. Dados locais e remotos permanecem separados.

## Administração e canais

- O botão de adicionar servidor abre somente as opções “Criar comunidade” e “Entrar com código”. O botão de adicionar canal abre “Novo canal”, com nome, tipo texto/voz e tópico opcional.
- A administração da comunidade é uma tela com Visão geral, Membros, Convites, Cargos e permissões, Canais e Zona de perigo. Cada seção salva sua própria alteração.
- Canais guardam tipo e tópico. Canais de voz entram na chamada correspondente; canais de texto mantêm histórico e composição de mensagens.
- Membros podem sair; somente o proprietário pode excluir a comunidade. A interface exige confirmação e a infraestrutura valida a permissão.

## Compartilhamento de convites

Separar entrada e criação de comunidade. O padrão é reutilizável e sem expiração; limite de usos e validade ficam em opções avançadas. Permitir copiar ou compartilhar o convite ativo em um clique. Na web, transportar o código no fragmento do link. Ao abrir, preencher o formulário após autenticação e consumir um uso somente quando a pessoa confirmar. Aceitar também código avulso. No aplicativo desktop, compartilhar o código. Preservar os limites e permissões do banco.
