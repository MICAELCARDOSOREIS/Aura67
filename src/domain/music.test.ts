import { expect, it } from "vitest";
import {
  empty,
  formatDuration,
  idsFromBody,
  updateQueue,
  videoId,
} from "./music";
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
it("extrai identificadores de YouTube no corpo da mensagem", () => {
  const body =
    "> Alguém: ouve essa\nhttps://www.youtube.com/watch?v=abc12345678&t=30s e também https://youtu.be/xyz12345678), mas ignore https://example.com/watch?v=abc12345678";
  expect(idsFromBody(body)).toEqual(["abc12345678", "xyz12345678"]);
  expect(idsFromBody("sem links aqui")).toEqual([]);
  expect(idsFromBody("https://youtu.be/curto")).toEqual([]);
});
it("formata durações do YouTube", () => {
  expect(formatDuration("PT4M13S")).toBe("4:13");
  expect(formatDuration("PT1H2M3S")).toBe("1:02:03");
  expect(formatDuration("")).toBe("");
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
