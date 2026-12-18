import { expect, test } from "@playwright/test";

test.skip("cadastro, sessão restaurada, saída e entrada por senha", async ({ page }) => {
  // TODO: Este spec requer build local sem NEXT_PUBLIC_SUPABASE_URL para que page.route() capture as chamadas.
  // Com build conectado, a URL real fica embedada no bundle e as requisições escapam do mock.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return test.skip();
  const email = "ana@users.aura67.invalid";
  const password = "senha-simulada";
  const user = { id: "12345678-1234-4234-8234-123456789012", email, user_metadata: { nickname: "Ana" } };
  let profile: { user_id: string; nickname: string } | undefined;
  await page.routeWebSocket(/.*/, () => {});
  await page.route(url + "/**", async route => {
    const req = route.request();
    const full = req.url();
    const path = new URL(full).pathname;
    if (full.includes("/auth/v1/signup") || full.includes("/auth/v1/token") || path.endsWith("/session")) {
      if (full.includes("/signup")) expect(req.postDataJSON().data.nickname).toBe("Ana");
      return route.fulfill({ json: { user, access_token: "mock", refresh_token: "mock", expires_in: 3600, token_type: "bearer" } });
    }
    if (path.endsWith("/profiles") && req.method() === "POST") {
      profile = req.postDataJSON();
      return route.fulfill({ json: null });
    }
    if (path.endsWith("/profiles") && profile)
      return route.fulfill({ json: [profile] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/");
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  async function credentials() {
    await page.getByLabel("Nome de usuário").fill("Ana");
    await page.getByLabel("Senha", { exact: true }).fill(password);
  }
  await click("Criar conta");
  await expect(page.getByText(/código|e-mail/i)).toHaveCount(0);
  await credentials();
  await click("Criar conta");
  await expect.poll(() => profile).toMatchObject({ user_id: user.id, nickname: "Ana" });
  await expect(page.getByRole("button", { name: "Mensagens diretas" })).toBeVisible();
  await page.reload();
  await click("Minha conta");
  await click("Sair da conta");
  await click("Sair");
  await expect(page.getByLabel("Nome de usuário")).toBeVisible();
  await page.reload();
  await credentials();
  await click("Entrar");
  await expect(page.getByLabel("Minha conta").first()).toBeVisible();
});
