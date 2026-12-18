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

test("service worker solicita aviso genérico ao receber push simulado", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const worker = context.serviceWorkers()[0];
  const shown = await worker.evaluate(async () => {
    const registration = (
      globalThis as unknown as { registration: ServiceWorkerRegistration }
    ).registration;
    // O Chromium headless não concede ao worker a permissão de notificação do sistema.
    const calls: unknown[] = [];
    registration.showNotification = async (title, options) => {
      calls.push([title, options?.body]);
    };
    const Push = (globalThis as unknown as { PushEvent: typeof Event })
      .PushEvent;
    globalThis.dispatchEvent(new Push("push"));
    return calls;
  });
  expect(shown).toEqual([["aura67", "Nova atividade na sua comunidade"]]);
});
