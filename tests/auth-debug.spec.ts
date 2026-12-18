import { expect, test } from "@playwright/test";

test("debug", async ({ page }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return test.skip();
  const user = { id: "12345678-1234-4234-8234-123456789012", email: "ana@users.aura67.invalid", user_metadata: { nickname: "Ana" } };
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
  
  let callLog: string[] = [];
  await page.routeWebSocket(/.*/, () => {});
  await page.route(url + "/**", async route => {
    const req = route.request();
    const full = req.url();
    const path = new URL(full).pathname;
    callLog.push(`${req.method()} ${path}${new URL(full).search}`);
    
    if (full.includes("/auth/v1/signup") || full.includes("/auth/v1/token") || path.endsWith("/session")) {
      console.log("AUTH ROUTE", full);
      return route.fulfill({ json: { user, session: { user, access_token: "mock", refresh_token: "mock" }, access_token: "mock", refresh_token: "mock", expires_in: 3600, token_type: "bearer" } });
    }
    if (path.endsWith("/profiles")) {
      console.log("PROFILES", req.method(), full);
      return route.fulfill({ json: [{ user_id: user.id, nickname: "Ana" }] });
    }
    console.log("FALLBACK", full);
    return route.fulfill({ json: [] });
  });
  
  await page.goto("/");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await page.getByLabel("Nome de usuário").fill("Ana");
  await page.getByLabel("Senha", { exact: true }).fill("senha-simulada");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  
  await page.waitForTimeout(5000);
  console.log("CALLS:", callLog);
  console.log("FINAL STATE:", await page.locator("body").textContent());
});
