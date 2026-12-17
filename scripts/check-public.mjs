import { loadEnvFile } from "node:process";
import { existsSync, readdirSync, statSync, readFileSync } from "node:fs";
if (existsSync(".env.local")) loadEnvFile(".env.local");
const secrets = Object.entries(process.env)
  .filter(
    ([k, v]) =>
      v &&
      (k.startsWith("PRIVATE_") ||
        [
          "DATABASE_URL",
          "CLOUDFLARE_API_TOKEN",
          "YOUTUBE_API_KEY",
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
