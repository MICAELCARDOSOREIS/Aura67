// DESATIVADA por custo (decisão do usuário em 2026-12-18): a live não usa
// mais o Cloudflare Stream, que exigia plano pago. A transmissão agora usa
// a própria chamada do canal (RealtimeKit quando configurado, senão WebRTC
// direto) e a tabela live_broadcasts guarda só a presença. Os secrets
// CF_ACCOUNT_ID/CLOUDFLARE_API_TOKEN podem ficar cadastrados, sem uso aqui.
// Mantemos o endpoint respondendo 410 para clientes antigos receberem uma
// mensagem clara em vez de um erro cru.
export async function handle(request) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
  };
  if (request.method === "OPTIONS")
    return Response.json({}, { status: 200, headers });
  return Response.json(
    {
      error:
        "A transmissão pelo Cloudflare Stream foi desativada. Atualize o aplicativo: a live agora usa a chamada do canal.",
    },
    { status: 410, headers },
  );
}
if (import.meta.main) Deno.serve((request) => handle(request));
