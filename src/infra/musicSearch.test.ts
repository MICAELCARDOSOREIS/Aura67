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
              thumbnails: { default: { url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/default.jpg" } },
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
});
