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
test("cria servidor e canal e recupera rascunho", async ({ page }) => {
  await page.goto("/");
  await page
    .getByLabel("Gerenciar comunidade", { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await page.getByPlaceholder("Nome do servidor").fill("Oficina");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await page.getByPlaceholder("Nome do canal").fill("design");
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(page.getByPlaceholder("Mensagem em #design")).toBeAttached();
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByPlaceholder("Mensagem em #design").fill("rascunho");
  await page.getByRole("button", { name: "geral" }).click();
  await page.getByRole("button", { name: "design" }).click();
  await expect(page.getByPlaceholder("Mensagem em #design")).toHaveValue(
    "rascunho",
  );
});
