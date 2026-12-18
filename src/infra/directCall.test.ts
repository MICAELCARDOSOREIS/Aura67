import { afterEach, expect, it, vi } from "vitest";
import { directCall } from "./directCall";

afterEach(() => vi.unstubAllGlobals());

it("prioriza movimento no Go Live e encerra as capturas ao parar e sair", async () => {
  const track = () => ({
    stop: vi.fn(),
    applyConstraints: vi.fn(),
    contentHint: "",
  });
  const sound = track();
  const mixed = track();
  vi.stubGlobal(
    "AudioContext",
    class {
      resume() {}
      close() {}
      createMediaStreamDestination() {
        return { stream: { getTracks: () => [mixed], getAudioTracks: () => [mixed] } };
      }
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
    },
  );
  const game = track(),
    screen = track();
  const capture = vi
    .fn()
    .mockResolvedValueOnce({
      getTracks: () => [sound, game],
      getVideoTracks: () => [game],
      getAudioTracks: () => [sound],
    })
    .mockResolvedValueOnce({ getTracks: () => [screen] });
  vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia: capture } });
  vi.stubGlobal("MediaStream", class {});
  vi.stubGlobal("document", {
    createElement: () => ({
      setAttribute: vi.fn(),
      append: vi.fn(),
      remove: vi.fn(),
      play: vi.fn().mockResolvedValue(undefined),
    }),
  });
  vi.stubGlobal(
    "WebSocket",
    class {
      onmessage?: (e: { data: string }) => void;
      constructor() {
        queueMicrotask(() =>
          this.onmessage?.({
            data: JSON.stringify({ type: "welcome", peers: [] }),
          }),
        );
      }
      close() {}
    },
  );
  const controller = new AbortController();
  const report = vi.fn();
  const room = await directCall(
    "wss://example.invalid",
    "test",
    controller.signal,
    report,
  );
  expect(capture).not.toHaveBeenCalled();
  await room.startScreenShare("game");
  expect(capture).toHaveBeenCalledWith({
    audio: true,
    video: { displaySurface: "window", frameRate: { ideal: 60 } },
  });
  expect(report).toHaveBeenLastCalledWith(
    expect.objectContaining({ gameAudio: true }),
  );
  expect(game.contentHint).toBe("motion");
  expect(game.applyConstraints).toHaveBeenCalledWith({
    width: { max: 1280 },
    height: { max: 720 },
    frameRate: { ideal: 30, max: 30 },
  });
  await room.setStreamSettings?.({ quality: "1080p", fps: 60 });
  expect(game.applyConstraints).toHaveBeenLastCalledWith({
    width: { max: 1920 },
    height: { max: 1080 },
    frameRate: { ideal: 60, max: 60 },
  });
  await room.stopScreenShare();
  expect(sound.stop).toHaveBeenCalledOnce();
  expect(game.stop).toHaveBeenCalledOnce();
  await room.startScreenShare("screen");
  expect(screen.contentHint).toBe("detail");
  controller.abort();
  expect(mixed.stop).toHaveBeenCalledOnce();
  expect(screen.stop).toHaveBeenCalledOnce();
});
