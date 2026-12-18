import { describe, expect, it, vi } from "vitest";
import {
  exitPip,
  hiddenMediaPolicy,
  onVisibilityChange,
  pipSupport,
  registerAutoPip,
  requestDocumentPip,
  requestVideoPip,
} from "./systemPip";

describe("suporte a PiP (feature-detect)", () => {
  it("sem APIs, tudo falso e nada lança", async () => {
    expect(pipSupport({}, {})).toEqual({ videoPip: false, documentPip: false, autoPip: false });
    expect((await requestVideoPip(null, {})).ok).toBe(false);
    expect((await requestDocumentPip({}, {})).ok).toBe(false);
    expect(await exitPip({})).toBe(false);
    expect(registerAutoPip(() => null, {}, {})).toBeNull();
  });

  it("vídeo PiP pede ao elemento; recusa vira motivo em português", async () => {
    const video = { requestPictureInPicture: vi.fn(async () => ({})) };
    const ok = await requestVideoPip(video, { pictureInPictureEnabled: true });
    expect(ok).toEqual({ ok: true, mode: "video" });
    const denied = {
      requestPictureInPicture: vi.fn(async () => {
        throw new Error("sem gesto");
      }),
    };
    const fail = await requestVideoPip(denied, { pictureInPictureEnabled: true });
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.reason).toMatch(/janela flutuante/);
  });

  it("document PiP só onde existe; auto-PiP registra e desregistra", async () => {
    const win = {
      documentPictureInPicture: { requestWindow: vi.fn(async () => ({ pip: true })) },
      navigator: { mediaSession: { setActionHandler: vi.fn() } },
    };
    expect(pipSupport({ pictureInPictureEnabled: true }, win)).toEqual({
      videoPip: true,
      documentPip: true,
      autoPip: true,
    });
    const doc = await requestDocumentPip({ width: 320 }, win);
    expect(doc.ok).toBe(true);
    const video = { requestPictureInPicture: vi.fn(async () => ({})) };
    const unregister = registerAutoPip(() => video, win, { pictureInPictureEnabled: true });
    expect(unregister).not.toBeNull();
    const handler = win.navigator.mediaSession.setActionHandler.mock.calls[0][1] as () => void;
    handler();
    expect(video.requestPictureInPicture).toHaveBeenCalled();
    unregister?.();
    expect(win.navigator.mediaSession.setActionHandler).toHaveBeenLastCalledWith(
      "enterpictureinpicture",
      null,
    );
  });
});

describe("política de segundo plano", () => {
  it("visível: tudo normal", () => {
    const policy = hiddenMediaPolicy({ hidden: false, transmitting: "game" });
    expect(policy.capLevel).toBe(0);
    expect(policy.pauseRemoteRendering).toBe(false);
  });

  it("oculto transmitindo: reduz degrau (facecam pausa), áudio continua", () => {
    expect(hiddenMediaPolicy({ hidden: true, transmitting: "facecam" }).capLevel).toBe(5);
    const game = hiddenMediaPolicy({ hidden: true, transmitting: "game" });
    expect(game.capLevel).toBe(3);
    expect(game.keepAudio).toBe(true);
    expect(game.pauseLocalPreview).toBe(true);
  });

  it("oculto assistindo: para de desenhar vídeo, mantém áudio", () => {
    const policy = hiddenMediaPolicy({ hidden: true, transmitting: null });
    expect(policy.pauseRemoteRendering).toBe(true);
    expect(policy.keepAudio).toBe(true);
    expect(policy.reason).toMatch(/áudio/);
  });

  it("onVisibilityChange observa e cancela", () => {
    const listeners = new Map<string, () => void>();
    const doc = {
      hidden: false,
      addEventListener: (type: string, cb: () => void) => listeners.set(type, cb),
      removeEventListener: (type: string) => listeners.delete(type),
    };
    const seen: boolean[] = [];
    const off = onVisibilityChange((h) => seen.push(h), doc);
    doc.hidden = true;
    listeners.get("visibilitychange")?.();
    expect(seen).toEqual([true]);
    off();
    expect(listeners.size).toBe(0);
  });
});
