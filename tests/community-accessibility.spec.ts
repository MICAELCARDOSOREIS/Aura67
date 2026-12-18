import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("gerencia o perfil pelo teclado em tela estreita", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByText("Comece a conversa")).toBeVisible();
  // "Minha conta" mora na gaveta de navegação no celular.
  await page
    .getByRole("button", { name: "Voltar para a lista de canais" })
    .click();
  const trigger = page.getByRole("button", { name: "Minha conta" });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Minha conta" });
  await expect(dialog.getByRole("button", { name: "Fechar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("tab", { name: "Seu perfil" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(
    dialog.getByRole("tab", { name: "Dados e backup" }),
  ).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await page.keyboard.press("Tab");
  const nickname = dialog.getByLabel("Seu apelido");
  await expect(nickname).toBeFocused();
  await nickname.fill("Lua");
  await expect(dialog.locator(".profile-identity strong")).toHaveText("Lua");
  await dialog.getByRole("button", { name: "Desfazer" }).click();
  await expect(nickname).toHaveValue("");
  await nickname.fill("Lua");
  await nickname.press("Enter");
  await expect(dialog.getByRole("status")).toContainText("Alteração salva");
  expect(
    await dialog
      .locator(".community-sections")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  const result = await new AxeBuilder({ page })
    .include(".community-dialog")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(nickname).toHaveValue("Lua");
  await nickname.fill("Rascunho");
  await page.keyboard.press("Escape");
  await trigger.press("Enter");
  await expect(nickname).toHaveValue("Lua");
});
