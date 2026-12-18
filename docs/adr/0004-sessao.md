# 0004 — Manter a conta conectada

Aceita. Conforme work/active/aura1000.md e o pedido de reduzir confirmações, usar persistência e renovação do Supabase no navegador. O SDK gerencia a sessão. O app não grava senha nem código. Sair encerra a sessão local e limpa rascunhos e cache de consultas.

O e-mail identifica a conta. O nome do cadastro inicializa o perfil após autenticação, sem substituir apelidos editados. Manter entrada por código para contas antigas. Limpar os dados do navegador ou perder a sessão exige nova entrada.
