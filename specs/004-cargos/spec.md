# Cargos e permissões avançadas
Conforme `work/active/aura1000.md`, `docs/adr/0002-chat.md` e `specs/002-comunidades/spec.md`, evoluir os papéis de servidor para `owner`, `admin`, `moderator` e `member` com matriz de permissões pura no domínio e aplicação estrita em PostgreSQL/RLS.
- `owner`: gerencia canais, convites, cargos (`admin`/`moderator`/`member`) e modera mensagens.
- `admin`: gerencia canais, convites, promove/remete entre `moderator` e `member` e modera mensagens.
- `moderator`: modera (exclui) mensagens de canais do servidor.
- `member`: participa de conversas, música e anexos sem poderes administrativos.
- Toda alteração de cargo e exclusão de mensagem é validada no servidor via RPCs dedicadas (`set_member_role` e `delete_message`) e verificada em PGlite.
