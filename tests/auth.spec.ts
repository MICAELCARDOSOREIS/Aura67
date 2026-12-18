import { expect, test } from "@playwright/test";

test("cadastro, sessão restaurada, saída e entrada por senha", async ({ page }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return test.skip();
  const email = "ana@users.aura67.invalid";
  const password = "senha-simulada";
  const user = { id: "12345678-1234-4234-8234-123456789012", email, user_metadata: { nickname: "Ana" } };
  let profile: { nickname: string } | undefined;
  await page.route(url + "/**", async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/signup") || path.endsWith("/token")) {
      expect(req.postDataJSON()).toMatchObject({ email, password });
      if (path.endsWith("/signup")) expect(req.postDataJSON().data.nickname).toBe("Ana");
      return route.fulfill({ json: { user, access_token: "mock", refresh_token: "mock", expires_in: 3600, token_type: "bearer" } });
    }
    if (path.endsWith("/profiles") && req.method() === "POST") profile = req.postDataJSON();
    return route.fulfill({ json: path.endsWith("/profiles") && profile ? [profile] : [] });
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
  await expect.poll(() => profile).toMatchObject({ nickname: "Ana" });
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
