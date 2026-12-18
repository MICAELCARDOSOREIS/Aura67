import { test, expect } from "@playwright/test";
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});
test("duas sessões WebRTC com sinalização local", async ({ browser }) => {
  test.setTimeout(60000);
  const peers = new Map<string, import("playwright").WebSocketRoute>();
  async function entrar(name: string) {
    const page = await browser.newPage();
    const id = crypto.randomUUID();
    await page.routeWebSocket(/.*/, (ws) => {
      if (!ws.url().includes("gateway.test")) return;
      ws.onMessage((raw) => {
        const { type, to, value } = JSON.parse(String(raw));
        peers.get(to)?.send(JSON.stringify({ type, value, from: id }));
      });
      ws.onClose(() => {
        peers.delete(id);
        for (const other of peers.values())
          other.send(JSON.stringify({ type: "leave", from: id }));
      });
      ws.send(JSON.stringify({ type: "welcome", peers: [...peers.keys()] }));
      peers.set(id, ws);
    });
    await page.route("https://**/*", (r) => {
      const path = new URL(r.request().url()).pathname;
      const user = { id, user_metadata: { nickname: name } };
      return r.fulfill({
        json: path.endsWith("/token")
          ? {
              user,
              access_token: "mock",
              refresh_token: "mock",
              expires_in: 3600,
              token_type: "bearer",
            }
          : path.endsWith("/call")
            ? { gateway: "wss://gateway.test", token: "mock" }
            : path.endsWith("/members")
              ? [{ user_id: id }]
              : path.endsWith("/profiles")
                ? [{ user_id: id, nickname: name }]
                : [],
      });
    });
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const ac = new AudioContext(),
          osc = ac.createOscillator(),
          dest = ac.createMediaStreamDestination();
        osc.connect(dest);
        osc.start();
        return dest.stream;
      };
      navigator.mediaDevices.getDisplayMedia = async () => {
        const c = document.createElement("canvas");
        c.width = 360;
        c.height = 780;
        const ctx = c.getContext("2d")!;
        setInterval(() => {
          ctx.fillStyle = "red";
          ctx.fillRect(0, 0, c.width, c.height);
        }, 50);
        const a = new AudioContext(),
          osc = a.createOscillator(),
          dest = a.createMediaStreamDestination();
        osc.connect(dest);
        osc.start();
        return new MediaStream([
          ...c.captureStream(20).getTracks(),
          ...dest.stream.getTracks(),
        ]);
      };
    });
    await page.goto("/");
    const login = page.getByLabel("Nome de usuário");
    await login
      .or(page.getByLabel("Mensagem", { exact: true }))
      .first()
      .waitFor();
    test.skip(!(await login.isVisible()), "Exige build conectado");
    await page.getByLabel("Nome de usuário").fill(name);
    await page.getByLabel("Senha", { exact: true }).fill("teste-simulado");
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
    await click("Entrar");
    await click("Chamada");
    for (const [width, height] of [
      [390, 844],
      [1860, 849],
      [1488, 680],
    ]) {
      await page.setViewportSize({ width, height });
      expect(
        await page
          .locator(".channel-call")
          .evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1);
      await expect(page.locator(".join-call")).toBeInViewport({ ratio: 1 });
      await expect(page.getByLabel("Mensagem", { exact: true })).toBeInViewport(
        { ratio: 1 },
      );
    }
    await click("Entrar na chamada");
    await expect(page.locator(".voice-list")).toContainText(name);
    return { page, click };
  }
  const a = await entrar("Ana"),
    b = await entrar("Bia");
  const list = b.page.locator(".voice-list");
  await expect(list).toContainText("Ana", { timeout: 15000 });
  await a.click("Ligar microfone");
  await expect(list.locator("[data-speaking=true]")).toContainText("Ana");
  await a.click("Desligar microfone");
  await a.click("Entrar ao vivo");
  await a.click("Escolher jogo e transmitir");
  await expect(list).toContainText("AO VIVO");
  await expect(a.page.getByText(/Áudio do jogo ativo/)).toBeVisible();
  await b.page
    .getByRole("button", { name: "jogos", exact: true })
    .click({ timeout: 5000 });
  await b.page.getByLabel("Mensagem", { exact: true }).fill("Assistindo");
  const video = b.page.locator(".direct-grid video").last();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth))
    .toBeGreaterThan(0);
  await video.click();
  await b.click("Tela cheia");
  await b.click("Girar transmissão 90° à direita");
  await expect(video).toHaveAttribute("data-angle", "90");
  await expect
    .poll(() =>
      video.evaluate((v: HTMLVideoElement) => {
        const frame = v.parentElement!.getBoundingClientRect();
        const rect = v.getBoundingClientRect();
        return (
          v.videoHeight > v.videoWidth &&
          Math.abs(frame.width - rect.width) < 1 &&
          Math.abs(frame.height - rect.height) < 1 &&
          Math.abs(frame.left - rect.left) < 1 &&
          Math.abs(frame.top - rect.top) < 1
        );
      }),
    )
    .toBe(true);
  await b.click("Sair da tela cheia");
  await expect(
    b.page.getByRole("button", { name: "Tela cheia", exact: true }),
  ).toBeVisible();
  await list.getByRole("slider").focus();
  await expect(list.getByRole("slider")).toBeFocused();
  await list.getByRole("slider").press("ArrowLeft");
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.volume))
    .toBe(0.99);
  await expect
    .poll(() =>
      video.evaluate(async (v: HTMLVideoElement) => {
        const ac = new AudioContext();
        const src = ac.createMediaStreamSource(v.srcObject as MediaStream);
        const analyser = ac.createAnalyser();
        src.connect(analyser);
        await new Promise((r) => setTimeout(r, 250));
        const data = new Uint8Array(1024);
        analyser.getByteFrequencyData(data);
        await ac.close();
        return Math.max(...data);
      }),
    )
    .toBeGreaterThan(10);
  await a.click("Parar transmissão");
  await expect(list).not.toContainText("AO VIVO");
  await expect(video).not.toHaveAttribute("data-angle", "90");
  await expect(b.page.locator(".rotate-stream")).toBeHidden();
  await a.click("Sair da chamada");
  await expect(list).not.toContainText("Ana");
  await b.click("Sair da chamada");
});
