# Comunidades e conversas privadas
Segundo work/active/aura1000.md e reference/Guia de Stacks e Arquiteturas.md, preservar exportação estática e separar adaptadores. Manter canais originais, criar servidores com canal geral, restringir administração ao dono, limitar convite a um uso por 24 horas e permitir mensagens diretas apenas após aceite de amizade. Testar com três identidades no PostgreSQL. Dados locais e remotos permanecem separados.

## Compartilhamento de convites

Separar entrada e criação de servidor. Permitir copiar ou compartilhar um convite do servidor ativo. Na web, transportar o código no fragmento do link. Ao abrir, preencher o formulário após autenticação e só consumir o convite quando a pessoa confirmar. Aceitar também código avulso. No aplicativo desktop, compartilhar o código. Preservar os limites e permissões do banco.
