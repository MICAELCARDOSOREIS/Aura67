import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

test("envia, reage e cita por toque, alternando fila de música e membros", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByLabel("Mensagem", { exact: true });
  await input.fill("Saudação por toque");
  await input.press("Enter");
  const item = page
    .locator("article")
    .filter({ hasText: "Saudação por toque" });
  await item.getByLabel("Reagir 👍").tap();
  await expect(item.getByText("👍 1")).toBeVisible();
  await item.getByLabel("Responder citando esta mensagem").tap();
  await expect(input).toHaveValue(/Saudação por toque/);
  await expect(input).toBeFocused();

  const music = page.getByRole("button", { name: "Abrir fila de música" });
  await music.tap();
  await expect(
    page.getByRole("heading", { name: "Fila de música" }),
  ).toBeVisible();
  await page
    .locator(".music-queue")
    .getByRole("button", { name: "Fechar fila de música" })
    .tap();
  await expect(
    page.getByRole("heading", { name: "Fila de música" }),
  ).toBeHidden();

  const members = page.getByRole("button", { name: "Mostrar membros" });
  await members.tap();
  await expect(
    page.getByRole("complementary", { name: "Membros" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Abrir fila de música" }).tap();
  await expect(
    page.getByRole("complementary", { name: "Membros" }),
  ).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "Fila de música" }),
  ).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Abrir fila de música" }),
  ).toBeFocused();

  await page.getByRole("button", { name: "Mostrar membros" }).tap();
  await expect(
    page.getByRole("complementary", { name: "Membros" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("complementary", { name: "Membros" }),
  ).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Mostrar membros" }),
  ).toBeFocused();
});
