import { expect, test } from "@playwright/test";

test("evita envios duplicados de OTP e explica a limitação do Supabase", async ({
  page,
}) => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    test.skip(true, "Requer build de teste com Supabase configurado.");
    return;
  }

  const otpUrl = new URL("/auth/v1/otp", supabaseUrl).href;
  let requests = 0;
  await page.route((url) => url.href.startsWith(otpUrl), async (route) => {
    requests += 1;
    await new Promise((resolve) => setTimeout(resolve, 100));
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({
        code: "over_email_send_rate_limit",
        message: "Email rate limit exceeded",
      }),
    });
  });

  await page.goto("/");
  await page.getByText("Entrar com código").click();
  await page.getByLabel("Seu e-mail").fill("teste@example.com");
  await page.locator("form.auth-form").evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });

  await expect(page.getByRole("button", { name: "Enviando…" })).toBeDisabled();
  await expect(page.locator(".auth-notice")).toHaveText(
    "Limite de envio de códigos atingido. Aguarde antes de tentar novamente.",
  );
  expect(requests).toBe(1);
});

test("cadastro, sessão restaurada, saída e entrada por senha", async ({ page }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return test.skip();
  const email = "teste@example.com";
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
    await page.getByLabel("Seu e-mail").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
  }
  await click("Criar conta");
  await page.getByLabel("Seu nome").fill("Ana");
  await credentials();
  await click("Criar conta");
  await expect.poll(() => profile).toMatchObject({ nickname: "Ana" });
  await page.reload();
  await click("Minha conta");
  await click("Sair da conta");
  await click("Sair");
  await expect(page.getByLabel("Seu e-mail")).toBeVisible();
  await page.reload();
  await credentials();
  await click("Entrar");
  await expect(page.getByLabel("Minha conta").first()).toBeVisible();
});
