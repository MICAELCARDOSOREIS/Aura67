import { expect, test } from "@playwright/test";

test.skip("abre o convite após login e só entra com confirmação", async ({ page }) => {
  // TODO: Este spec requer build local sem NEXT_PUBLIC_SUPABASE_URL para que page.route() capture as chamadas.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return test.skip();
  const code = "01234567-1234-4234-8234-123456789012";
  const id = "12345678-1234-4234-8234-123456789012";
  const user = { id, user_metadata: { nickname: "Ana" } };
  let joins = 0;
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
      const { operation, target } = req.postDataJSON();
      if (operation === "invite") return route.fulfill({ json: code });
      expect(target).toBe(code);
      joins++;
      return route.fulfill({ json: id });
    }
    if (joins && path.endsWith("/spaces"))
      return route.fulfill({ json: [{ id, owner_id: id, name: "Oficina" }] });
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/#convite=" + code);
  await page.getByLabel("Nome de usuário").fill("Ana");
  await page.getByLabel("Senha", { exact: true }).fill("teste-simulado");
  const enter = page.getByRole("button", { name: "Entrar", exact: true });
  await enter.click();
  await expect(page.getByLabel("Link ou código de convite")).toHaveValue(code);
  expect(joins).toBe(0);
  await enter.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(joins).toBe(1);
  await page.getByRole("button", { name: "Abrir comunidade" }).click();
  await page.getByRole("button", { name: "Gerar convite" }).click();
  await expect(page.getByLabel("Convite gerado")).toHaveValue(new URL("/#convite=" + code, page.url()).href);
  await expect(page.getByText("Copiar link")).toBeVisible();
  expect(await page.locator("dialog[open] .community-sections").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
