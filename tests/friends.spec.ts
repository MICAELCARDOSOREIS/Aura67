import { expect, test } from "@playwright/test";

test.skip("gerencia amigos pelo teclado em tela estreita", async ({ page }) => {
  // TODO: Este spec requer build local sem NEXT_PUBLIC_SUPABASE_URL para que page.route() capture as chamadas.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return test.skip();
  const id = "12345678-1234-4234-8234-123456789012";
  const other = "23456789-1234-4234-8234-123456789012";
  const user = { id, user_metadata: { nickname: "Ana" } };
  let sent = false;
  await page.routeWebSocket(/.*/, () => {});
  await page.route(url + "/**", route => {
    const req = route.request();
    const full = req.url();
    const path = new URL(full).pathname;
    if (full.includes("/auth/v1/token") || path.endsWith("/session"))
      return route.fulfill({ json: { user, access_token: "mock", refresh_token: "mock", expires_in: 3600, token_type: "bearer" } });
    if (path.endsWith("/profiles"))
      return route.fulfill({ json: [{ user_id: id, nickname: "Ana" }] });
    if (path.endsWith("/manage_space")) {
      expect(req.postDataJSON()).toMatchObject({ operation: "request", target: other });
      sent = true;
      return route.fulfill({ json: null });
    }
    if (sent && path.endsWith("/contacts"))
      return route.fulfill({ json: [{ sender: id, recipient: other, room: null }] });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByLabel("Nome de usuário").fill("Ana");
  await page.getByLabel("Senha", { exact: true }).fill("teste-simulado");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: "Abrir comunidade" }).click();
  await page.getByRole("tab", { name: "Servidores" }).press("ArrowRight");
  const input = page.getByLabel("ID de um amigo");
  for (const [value, message] of [["abc", "ID inválido"], [id, "Esse é o seu ID"], [other, "Pedidos enviados"], [other, "Você já enviou"]]) {
    await input.fill(value);
    await input.press("Enter");
    await expect(page.locator("dialog[open]").getByText(message)).toBeVisible();
  }
  expect(await page.locator("dialog[open] .community-sections").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
