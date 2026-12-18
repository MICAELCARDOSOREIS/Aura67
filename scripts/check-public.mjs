import { loadEnvFile } from "node:process";
import { existsSync, readdirSync, statSync, readFileSync } from "node:fs";
for (const file of [".env.local",".env",".env.aura-services"]) if (existsSync(file)) loadEnvFile(file);
const secrets = Object.entries(process.env)
  .filter(
    ([k, v]) =>
      v &&
      (k.startsWith("PRIVATE_") ||
        [
          "DATABASE_URL",
          "CLOUDFLARE_API_TOKEN",
          "YOUTUBE_API_KEY",
          "R2_ACCESS_KEY_ID",
          "R2_SECRET_ACCESS_KEY",
          "VAPID_PRIVATE_KEY",
          "FILE_SIGNING_KEY",
          "CALL_SIGNING_KEY",
          "SUPABASE_SERVICE_ROLE_KEY",
          "SUPABASE_SECRET_KEY",
        ].includes(k)),
  )
  .map(([, v]) => v);
if (process.env.DATABASE_URL) {
  const password = new URL(process.env.DATABASE_URL).password;
  if (password) secrets.push(password, decodeURIComponent(password));
}
for (const path of readdirSync("out", { recursive: true })) {
  const file = "out/" + path;
  if (!statSync(file).isFile()) continue;
  const buffer = readFileSync(file);
  if (secrets.some((s) => buffer.includes(s)))
    throw Error(
      "Segredo encontrado no pacote público. Distribuição bloqueada.",
    );
}
console.log("Verificação de segredos configurados concluída.");
