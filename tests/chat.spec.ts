import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("sincroniza duas abas, isola canais e persiste no celular", async ({
  page,
  context,
}) => {
  const second = await context.newPage();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  // No celular a navegação é uma gaveta: o chat abre em largura total
  // e o botão voltar leva à lista de canais.
  await expect(
    page.getByRole("button", { name: "Voltar para a lista de canais" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /jogos/i })).toBeHidden();
  for (const tab of [page, second]) {
    await tab.goto("/");
    await expect(tab.getByText("Comece a conversa")).toBeVisible();
  }
  await page.getByLabel("Mensagem", { exact: true }).fill("Olá, aura!");
  await page.getByLabel("Enviar").click();
  await expect(second.getByText("Olá, aura!")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Voltar para a lista de canais" })
    .click();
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
  await page.getByRole("button", { name: "Adicionar servidor" }).click();
  const serverDialog = page.getByRole("dialog");
  await serverDialog.getByRole("button", { name: /Criar comunidade/ }).click();
  await serverDialog.getByLabel("Nome da comunidade").fill("Oficina");
  await serverDialog.getByRole("button", { name: "Criar comunidade" }).click();
  await expect(
    page.getByRole("button", { name: "Servidor Oficina" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Adicionar canal" }).click();
  const channelDialog = page.getByRole("dialog", { name: "Novo canal" });
  await channelDialog.getByLabel("Nome do canal").fill("design");
  await channelDialog.getByRole("button", { name: "Criar canal" }).click();
  await expect(page.getByPlaceholder("Escreva em #design")).toBeAttached();
  await page.getByPlaceholder("Escreva em #design").fill("rascunho");
  await page.getByRole("button", { name: "Servidor Início" }).click();
  await page.getByRole("button", { name: "geral" }).click();
  await page.getByRole("button", { name: "Servidor Oficina" }).click();
  await page.getByRole("button", { name: "design" }).click();
  await expect(page.getByPlaceholder("Escreva em #design")).toHaveValue(
    "rascunho",
  );
});

test("mostra estado offline e reconcilia ao voltar", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await context.setOffline(true);
  await expect(page.locator(".connection-state")).toContainText("Sem conexão");
  await context.setOffline(false);
  await expect(page.locator(".connection-state")).not.toBeVisible();
});

test("permite pular a navegação pelo teclado", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Pular para o conteúdo" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#conteudo-principal")).toBeVisible();
});

test("não encontra violações automatizadas WCAG no modo local", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Comece a conversa")).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});

test("exporta o histórico local em JSON e Markdown", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Mensagem", { exact: true }).fill("Registro de teste");
  await page.getByLabel("Enviar mensagem", { exact: true }).click();
  await expect(page.getByText("Registro de teste")).toBeVisible();
  await page.getByRole("button", { name: "Minha conta" }).click();
  await page.getByText("Dados e backup", { exact: true }).click();
  for (const format of ["JSON", "Markdown"]) {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar " + format }).click();
    const download = await pending;
    const stream = await download.createReadStream();
    let content = "";
    stream.setEncoding("utf8");
    for await (const chunk of stream) content += chunk;
    if (format === "JSON") {
      const data = JSON.parse(content);
      expect(data.mode).toBe("local");
      expect(data.channels[0].messages[0].body).toBe("Registro de teste");
    } else expect(content).toContain("Registro de teste");
  }
});
