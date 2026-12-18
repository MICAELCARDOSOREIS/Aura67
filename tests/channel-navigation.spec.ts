import { test, expect } from "@playwright/test";

test("navega entre canais, insere emoji e busca no histórico carregado", async ({
  page,
}) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Canais de texto" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "jogos" })).toBeHidden();
  await toggle.click();
  await page.getByRole("button", { name: "jogos" }).click();
  const input = page.getByLabel("Mensagem", { exact: true });
  await input.fill("Partida ");
  await page.getByRole("button", { name: "Inserir emoji" }).click();
  await page.getByRole("button", { name: "🎮" }).click();
  await expect(input).toBeFocused();
  await input.press("Enter");
  await expect(page.getByText("Partida 🎮")).toBeVisible();
  const search = page.getByRole("searchbox");
  await search.fill("outra");
  await expect(page.getByText("Nenhuma mensagem encontrada.")).toBeVisible();
  await search.fill("PARTIDA");
  await expect(page.getByText("Partida 🎮")).toBeVisible();
  await page.getByRole("button", { name: "Mostrar membros" }).click();
  await expect(
    page.getByRole("complementary", { name: "Membros" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "geral" }).click();
  await expect(search).toHaveValue("");
});

test("busca canal pelo teclado, escreve em várias linhas e agrupa mensagens", async ({
  page,
}) => {
  await page.goto("/");
  const editor = page.getByLabel("Mensagem", { exact: true });
  await expect(editor).toBeVisible();
  await page.keyboard.press("Control+k");
  const finder = page.getByRole("dialog", { name: "Buscar canal" });
  await finder.getByRole("searchbox").fill("jog");
  await page.keyboard.press("Enter");
  await expect(page.getByPlaceholder("Escreva em #jogos")).toBeFocused();
  await editor.fill("linha 1");
  await editor.press("Shift+Enter");
  await editor.pressSequentially("linha 2");
  await expect(editor).toHaveValue("linha 1\nlinha 2");
  await editor.press("Enter");
  await expect(page.getByRole("article")).toHaveCount(1);
  await editor.fill("outra mensagem");
  await editor.press("Enter");
  await expect(page.getByRole("article").last()).toHaveAttribute(
    "data-grouped",
    "true",
  );
  await expect(page.locator(".day-divider")).toHaveCount(1);
});

test("alterna entre membros e música e devolve o foco no celular", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const members = page.getByRole("button", { name: "Mostrar membros" });
  await members.click();
  await page.getByRole("button", { name: "Abrir fila de música" }).click();
  await expect(
    page.getByRole("complementary", { name: "Membros" }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Fila de música" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Abrir fila de música" }),
  ).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
