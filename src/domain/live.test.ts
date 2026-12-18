import { expect, it } from "vitest";
import {
  audienceQuality,
  formatLiveDuration,
  meshRoomFull,
  MESH_AUDIENCE_LIMIT,
  MESH_PUBLISHER_LIMIT,
} from "./live";

it("audiência não fica travada em 4: teto do mesh é maior que o de publicadores", () => {
  expect(MESH_PUBLISHER_LIMIT).toBe(4);
  expect(MESH_AUDIENCE_LIMIT).toBeGreaterThan(4);
  expect(meshRoomFull(1, 4)).toBe(false);
  expect(meshRoomFull(1, MESH_AUDIENCE_LIMIT)).toBe(false);
  expect(meshRoomFull(1, MESH_AUDIENCE_LIMIT + 1)).toBe(true);
  expect(meshRoomFull(MESH_PUBLISHER_LIMIT + 1, 0)).toBe(true);
});

it("qualidade do anfitrião cai em degraus conforme a audiência cresce", () => {
  const tiers = [1, 3, 6, 12].map((viewers) => audienceQuality(viewers));
  for (let i = 1; i < tiers.length; i++)
    expect(tiers[i].maxBitrate).toBeLessThan(tiers[i - 1].maxBitrate);
  // Upload total estimado no teto continua em faixa de banda larga comum.
  const worst = audienceQuality(MESH_AUDIENCE_LIMIT);
  expect(worst.maxBitrate * MESH_AUDIENCE_LIMIT).toBeLessThanOrEqual(8_000_000);
});

it("formata a duração da live", () => {
  const start = new Date("2026-12-18T18:00:00Z").toISOString();
  expect(formatLiveDuration(start, Date.parse(start) + 65_000)).toBe("1:05");
  expect(formatLiveDuration(start, Date.parse(start) + 3_725_000)).toBe("1:02:05");
});
