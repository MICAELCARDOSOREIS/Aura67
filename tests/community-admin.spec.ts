import { expect, test } from "@playwright/test";

test("cria comunidade e canal de voz e administra os dados", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Adicionar servidor" }).click();

  const serverDialog = page.getByRole("dialog");
  await serverDialog.getByRole("button", { name: /Criar comunidade/ }).click();
  await serverDialog.getByLabel("Nome da comunidade").fill("Clube de leitura");
  await serverDialog.getByRole("button", { name: "Criar comunidade" }).click();
  await expect(serverDialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Gerenciar comunidade" }),
  ).toContainText("Clube de leitura");

  await page.getByRole("button", { name: "Adicionar canal" }).click();
  const channelDialog = page.getByRole("dialog", { name: "Novo canal" });
  await channelDialog.getByLabel("Nome do canal").fill("Leitura ao vivo");
  await channelDialog.getByLabel("Voz").check();
  await channelDialog.getByLabel("Tópico opcional").fill("Encontros semanais");
  await channelDialog.getByRole("button", { name: "Criar canal" }).click();
  await expect(channelDialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Voz · Leitura ao vivo" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Gerenciar comunidade" }).click();
  const settings = page.getByRole("dialog", { name: /Configurações de Clube/ });
  await settings.getByRole("tab", { name: "Canais" }).click();
  await expect(settings.getByText("Encontros semanais")).toBeVisible();
  await settings.getByRole("tab", { name: "Visão geral" }).click();
  await settings.getByLabel("Nome da comunidade").fill("Clube atualizado");
  await settings.getByRole("button", { name: "Salvar nome" }).click();
  await expect(
    page.getByRole("button", { name: "Gerenciar comunidade" }),
  ).toContainText("Clube atualizado");

  await settings.getByRole("tab", { name: "Zona de perigo" }).click();
  await settings.getByRole("button", { name: "Excluir comunidade" }).click();
  const confirm = page.getByRole("dialog", { name: "Excluir esta comunidade?" });
  await confirm.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(settings).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Servidor Clube atualizado" }),
  ).toHaveCount(0);
});
