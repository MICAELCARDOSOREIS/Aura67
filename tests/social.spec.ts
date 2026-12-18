import { test, expect } from "@playwright/test";
test("reage, edita, cita e mantém o status", async ({ page }) => {
  await page.goto("/");
  const input = page.getByLabel("Mensagem", { exact: true });
  await input.fill("Uma pergunta");
  await input.press("Enter");
  const item = page.locator("article").filter({ hasText: "Uma pergunta" });
  await item.hover();
  await item.getByLabel("Reagir 👍").click();
  await expect(item.getByText("👍 1")).toBeVisible();
  page.once("dialog", (d) => d.accept("Outra pergunta"));
  await item.getByTitle("Editar mensagem").click();
  await expect(page.getByText("Outra pergunta (editada)")).toBeVisible();
  await page.locator("article").filter({ hasText: "Outra pergunta" }).hover();
  await page.getByTitle("Responder", { exact: true }).click();
  await expect(input).toHaveValue(/Outra pergunta/);
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Ausente");
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }),
  ).toHaveValue("Ausente");
  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }),
  ).toHaveValue("Ausente");
});
