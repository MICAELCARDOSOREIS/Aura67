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
