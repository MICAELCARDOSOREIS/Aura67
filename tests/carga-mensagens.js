import http from "k6/http";
import { check, sleep } from "k6";

// Executar somente contra projeto Supabase isolado de homologação.
const supabaseUrl = __ENV.SUPABASE_URL;
const anonKey = __ENV.SUPABASE_PUBLISHABLE_KEY;
const accessToken = __ENV.TEST_ACCESS_TOKEN;
const room = __ENV.TEST_ROOM || "geral";

export const options = {
  stages: [
    { duration: "10s", target: 5 },
    { duration: "30s", target: 15 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<600", "p(99)<1200"],
    checks: ["rate>0.95"],
  },
};

function uuidV4() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function () {
  if (!supabaseUrl || !anonKey || !accessToken) {
    throw new Error(
      "Defina SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY e TEST_ACCESS_TOKEN para testar carga de mensagens.",
    );
  }
  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };
  const write = http.post(
    `${supabaseUrl}/rest/v1/messages`,
    JSON.stringify({
      id: uuidV4(),
      room,
      body: `carga-${__VU}-${__ITER}`,
    }),
    { headers, tags: { op: "write_message" } },
  );
  check(write, {
    "escrita aceita ou limitada por anti-abuso": (r) =>
      r.status === 201 || r.status === 429 ||
      (r.status === 400 && r.body.includes("Limite de envio excedido")),
  });

  const read = http.get(
    `${supabaseUrl}/rest/v1/messages?select=id,created&room=eq.${encodeURIComponent(room)}&order=created.desc&limit=50`,
    { headers, tags: { op: "read_history" } },
  );
  check(read, {
    "leitura de histórico 200": (r) => r.status === 200,
  });
  sleep(1);
}
