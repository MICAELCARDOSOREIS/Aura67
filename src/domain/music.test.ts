import { expect, it } from "vitest";
import { empty, updateQueue, videoId } from "./music";
it("valida o host e o identificador antes de incorporar vídeos", () => {
  for (const url of [
    "https://youtu.be/abc12345678",
    "https://music.youtube.com/watch?v=abc12345678",
  ])
    expect(videoId(url)).toBe("abc12345678");
  for (const url of [
    "https://youtube.com.evil.example/watch?v=abc12345678",
    "https://youtu.be/abc",
  ])
    expect(() => videoId(url)).toThrow();
});
it("eventos de fim simultâneos avançam apenas uma vez", () => {
  const first = updateQueue(empty, "abc12345678", "a");
  const next = updateQueue(updateQueue(first, "xyz12345678", "b"), 0, "c");
  expect(updateQueue(next, 0, "d")).toEqual({
    videos: ["xyz12345678"],
    revision: 1,
    started: "c",
  });
});
