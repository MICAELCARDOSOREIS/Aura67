import { test, expect } from "@playwright/test";

test.skip("chamada no canal preserva navegação e rascunho", async ({ page }) => {
  // TODO: Este spec requer build local sem NEXT_PUBLIC_SUPABASE_URL para que page.route() capture as chamadas.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || process.env.NEXT_PUBLIC_CALLS !== "true") return test.skip();
  const user = { id: "12345678-1234-4234-8234-123456789012", user_metadata: { nickname: "Ana" } };
  await page.routeWebSocket(/.*/, socket => {
    if (socket.url().includes("gateway.test"))
      socket.send(JSON.stringify({ type: "welcome", peers: [] }));
  });
  await page.route(url + "/**", route => {
    const full = route.request().url();
    const path = new URL(full).pathname;
    if (full.includes("/auth/v1/token") || path.endsWith("/session"))
      return route.fulfill({ json: { user, access_token: "mock", refresh_token: "mock", expires_in: 3600, token_type: "bearer" } });
    if (path.endsWith("/profiles"))
      return route.fulfill({ json: [{ user_id: user.id, nickname: "Ana" }] });
    if (path.endsWith("/call"))
      return route.fulfill({ json: { gateway: "wss://gateway.test", token: "mock" } });
    return route.fulfill({ json: path.endsWith("/members") ? [{ user_id: user.id }] : [] });
  });
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await page.goto("/");
  await page.getByLabel("Nome de usuário").fill("Ana");
  await page.getByLabel("Senha", { exact: true }).fill("teste-simulado");
  await click("Entrar");
  const input = page.getByLabel("Mensagem", { exact: true });
  await input.fill("Rascunho");
  await click("Chamada");
  await click("Entrar na chamada");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator(".community-content .call-stage")).toBeVisible();
  await expect(page.getByRole("button", { name: /jogos/i }).first()).toBeVisible();
  await expect(input).toBeVisible();
  await page.locator("#channels button").filter({hasText:"jogos"}).first().click();
  await expect(page.locator(".call-stage")).toBeVisible();
  await page.locator("#channels button").filter({hasText:"geral"}).first().click();
  await click("Tela cheia");
  await click("Sair da tela cheia");
  await click("Sair da chamada");
  await expect(input).toHaveValue("Rascunho");
  await expect(input).toBeFocused();
});
