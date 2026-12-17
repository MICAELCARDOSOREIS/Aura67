import { test, expect } from "@playwright/test";
test("sincroniza duas abas, isola canais e persiste no celular", async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  await page.setViewportSize({ width: 360, height: 740 });
  for (const tab of [page, second]) {
    await tab.goto("/");
    await expect(tab.getByText("Comece a conversa")).toBeVisible();
  }
  await page.getByLabel("Mensagem", { exact: true }).fill("Olá, aura!");
  await page.getByLabel("Enviar").click();
  await expect(second.getByText("Olá, aura!")).toHaveCount(1);
  await page.getByRole("button", { name: /jogos/i }).click();
  await expect(page.getByText("Comece a conversa")).toBeVisible();
  await expect(page.getByText("Olá, aura!")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Olá, aura!")).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
