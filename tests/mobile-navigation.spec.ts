import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

test("gaveta de canais abre, prende o foco, fecha e devolve o foco", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Comece a conversa")).toBeVisible();

  const back = page.getByRole("button", {
    name: "Voltar para a lista de canais",
  });
  await expect(back).toBeVisible();
  // Fechada, a gaveta não rouba largura nem aparece no chat.
  await expect(page.getByRole("button", { name: "jogos" })).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);

  await back.tap();
  const drawer = page.getByRole("dialog", {
    name: "Navegação de servidores e canais",
  });
  await expect(drawer).toBeVisible();
  await expect(page.getByRole("button", { name: "jogos" })).toBeVisible();
  // Canal atual marcado e foco dentro da gaveta.
  await expect(
    drawer.locator('.channel-nav [aria-current="true"]'),
  ).toContainText("geral");
  expect(
    await page.evaluate(() =>
      document
        .getElementById("navegacao-comunidade")
        ?.contains(document.activeElement),
    ),
  ).toBe(true);

  // Esc fecha e devolve o foco para o botão voltar.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "jogos" })).toBeHidden();
  await expect(back).toBeFocused();

  // Toque fora (backdrop) fecha.
  await back.tap();
  await expect(page.getByRole("button", { name: "jogos" })).toBeVisible();
  await page.touchscreen.tap(352, 400);
  await expect(page.getByRole("button", { name: "jogos" })).toBeHidden();

  // Escolher um canal fecha a gaveta e foca o compositor.
  await back.tap();
  await page.getByRole("button", { name: "jogos" }).tap();
  await expect(page.getByRole("button", { name: "jogos" })).toBeHidden();
  await expect(page.getByPlaceholder("Escreva em #jogos")).toBeFocused();
  await expect(page.getByRole("heading", { name: "jogos", exact: true })).toBeVisible();
});

test("deslizar para a esquerda fecha a gaveta", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Comece a conversa")).toBeVisible();
  await page
    .getByRole("button", { name: "Voltar para a lista de canais" })
    .tap();
  await expect(page.getByRole("button", { name: "jogos" })).toBeVisible();

  await page.evaluate(() => {
    const drawer = document.getElementById("navegacao-comunidade")!;
    const fire = (type: string, x: number, y: number) => {
      const touch = new Touch({
        identifier: 1,
        target: drawer,
        clientX: x,
        clientY: y,
      });
      drawer.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === "touchend" ? [] : [touch],
          changedTouches: [touch],
        }),
      );
    };
    fire("touchstart", 260, 400);
    fire("touchmove", 180, 404);
    fire("touchend", 110, 406);
  });
  await expect(page.getByRole("button", { name: "jogos" })).toBeHidden();
});

test("chat e compositor cabem em 360px com alvos de toque grandes", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByLabel("Mensagem", { exact: true });
  await input.fill(
    "palavra-muito-longa-sem-espacos-para-testar-a-quebra-no-celular-360px",
  );
  await page.getByRole("button", { name: "Enviar mensagem" }).tap();
  const article = page.locator("article").last();
  await expect(article).toContainText("palavra-muito-longa");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect(
    await article.evaluate((el) => el.getBoundingClientRect().width),
  ).toBeLessThanOrEqual(360);

  for (const name of ["Inserir emoji", "Enviar mensagem"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  // E na outra ponta da faixa alvo, 430px, também sem rolagem lateral.
  await page.setViewportSize({ width: 430, height: 932 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(430);
  await page.setViewportSize({ width: 360, height: 740 });

  const reaction = article.getByLabel("Reagir 👍");
  const reactionBox = await reaction.boundingBox();
  expect(reactionBox?.width).toBeGreaterThanOrEqual(44);
  expect(reactionBox?.height).toBeGreaterThanOrEqual(44);
});
