// O termo é literal: escapa os metacaracteres para a busca no servidor
// (operador imatch/~* do PostgREST) não interpretar curingas do usuário,
// como % e _ do LIKE ou * (alias de % no PostgREST).
export function messageSearchPattern(term: string) {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
