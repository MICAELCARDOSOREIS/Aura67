import { describe, expect, it } from "vitest";
import { initial } from "./community";
import {
  buildExportBundle,
  formatExportMarkdown,
  validateExportJson,
} from "./export";

describe("exportação e backup", () => {
  it("gera pacote JSON versionado e Markdown legível sem segredos", () => {
    const bundle = buildExportBundle({
      mode: "local",
      directory: initial,
      exportedAt: "2026-12-17T21:30:00.000Z",
      messagesByRoom: {
        geral: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            room: "geral",
            author: "local",
            body: "Olá mundo",
            created: "2026-12-17T21:29:00.000Z",
          },
        ],
      },
    });
    expect(bundle.schemaVersion).toBe(1);
    expect(bundle.channels[0].messages).toHaveLength(1);
    const parsed = validateExportJson(JSON.stringify(bundle));
    expect(parsed.app).toBe("aura67");

    const md = formatExportMarkdown(bundle);
    expect(md).toContain("# Exportação aura67 (modo local)");
    expect(md).toContain("## #geral");
    expect(md).toContain("Olá mundo");
  });

  it("rejeita JSON de backup com esquema inválido", () => {
    expect(() => validateExportJson('{"schemaVersion":99}')).toThrow();
  });
});
