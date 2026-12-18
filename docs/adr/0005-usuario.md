# 0005 — Entrada por nome de usuário e senha

Substitui a identificação e o acesso por código do ADR 0004 por pedido do usuário. Conforme work/active/aura1000.md, manter Supabase e a interface compartilhada. Preservar a sessão renovável.

Usar de 3 a 32 caracteres ASCII alfanuméricos ou sublinhados. O nome em minúsculas forma o identificador interno no domínio reservado users.aura67.invalid. O Supabase controla a unicidade e a senha. O apelido editável não altera o login. Contas anteriores com senha ainda aceitam e-mail no mesmo campo. Sem caixa postal, não há recuperação automática por e-mail. Ver pré-requisitos em docs/operacao.md.
