import { test, expect } from "@playwright/test";
test("reabre a interface e envia mensagem local sem internet", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByText("Comece a conversa")).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await expect(page.getByText(/Sem conexão/)).toBeVisible();
  await page.reload();
  await page.getByLabel("Mensagem", { exact: true }).fill("Estou offline");
  await page.getByLabel("Enviar").click();
  await expect(page.getByText("Estou offline")).toHaveCount(1);
  await page.reload();
  await expect(page.getByText("Estou offline")).toHaveCount(1);
});
