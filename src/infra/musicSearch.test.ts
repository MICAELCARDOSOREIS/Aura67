import { beforeEach, describe, expect, it } from "vitest";
import {
  clearSearchCache,
  handle,
} from "../../supabase/functions/youtube-search/index.js";

const env = (key: string) =>
  ({
    SUPABASE_URL: "https://proj.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    YOUTUBE_API_KEY: "yt-secret-key",
  })[key] ?? "";

describe("youtube-search edge function", () => {
  beforeEach(() => clearSearchCache());

  it("rejeita requisição sem autenticação e consulta YouTube com cache curto", async () => {
    const unauth = await handle(
      new Request("https://fn.test", {
        method: "POST",
        body: JSON.stringify({ q: "lofi" }),
      }),
      env,
    );
    expect(unauth.status).toBe(401);

    let ytCalls = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) {
        return Response.json({ id: "11111111-1111-4111-8111-111111111111" });
      }
      ytCalls++;
      return Response.json({
        items: [
          {
            id: { videoId: "dQw4w9WgXcQ" },
            snippet: {
              title: "Lo-fi Beats",
              channelTitle: "Radio",
              thumbnails: {
                default: {
                  url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg",
                },
              },
            },
          },
        ],
      });
    };

    const req = () =>
      new Request("https://fn.test", {
        method: "POST",
        headers: { authorization: "Bearer token" },
        body: JSON.stringify({ q: "lofi" }),
      });

    const first = await handle(req(), env, mockFetch, () => 1000);
    expect(first.status).toBe(200);
    const body1 = await first.json();
    expect(body1.items).toHaveLength(1);
    expect(body1.cached).toBe(false);

    const second = await handle(req(), env, mockFetch, () => 2000);
    const body2 = await second.json();
    expect(body2.cached).toBe(true);
    expect(ytCalls).toBe(1);
  });

  it("consulta metadados por identificador com título, canal e duração", async () => {
    let ytUrl = "";
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) {
        return Response.json({ id: "11111111-1111-4111-8111-111111111111" });
      }
      ytUrl = url;
      return Response.json({
        items: [
          {
            id: "abc12345678",
            snippet: {
              title: "Música exemplo",
              channelTitle: "Canal",
              thumbnails: {},
            },
            contentDetails: { duration: "PT4M13S" },
          },
        ],
      });
    };
    const req = () =>
      new Request("https://fn.test", {
        method: "POST",
        headers: { authorization: "Bearer token" },
        body: JSON.stringify({ ids: ["abc12345678", "abc12345678"] }),
      });
    const result = await handle(req(), env, mockFetch, () => 5000);
    expect(result.status).toBe(200);
    expect(ytUrl).toContain("/youtube/v3/videos?");
    expect(ytUrl).toContain("id=abc12345678");
    expect(ytUrl).toContain("contentDetails");
    const body = await result.json();
    expect(body.items).toEqual([
      {
        id: "abc12345678",
        title: "Música exemplo",
        channel: "Canal",
        thumbnail: "https://i.ytimg.com/vi/abc12345678/default.jpg",
        duration: "PT4M13S",
      },
    ]);
    const repeated = await handle(req(), env, mockFetch, () => 5500);
    const repeatedBody = await repeated.json();
    expect(repeatedBody.cached).toBe(true);

    const invalid = await handle(
      new Request("https://fn.test", {
        method: "POST",
        headers: { authorization: "Bearer token" },
        body: JSON.stringify({ ids: [] }),
      }),
      env,
      mockFetch,
      () => 6000,
    );
    expect(invalid.status).toBe(400);
  });
});
