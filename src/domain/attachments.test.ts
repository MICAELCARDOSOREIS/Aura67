import { describe, expect, it } from "vitest";
import {
  formatBytes,
  MAX_ATTACHMENT_BYTES,
  sanitizeFilename,
  validateAttachment,
} from "./attachments";

describe("anexos R2", () => {
  it("valida arquivos permitidos e sanitiza nomes", () => {
    const meta = validateAttachment({
      name: "../relatório final (2026).pdf",
      type: "application/pdf",
      size: 2048,
    });
    expect(meta.mimeType).toBe("application/pdf");
    expect(meta.filename).not.toContain("/");
    expect(sanitizeFilename("   ")).toBe("arquivo");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("rejeita tipos proibidos ou arquivos acima de 10 MB", () => {
    expect(() =>
      validateAttachment({
        name: "script.exe",
        type: "application/x-msdownload",
        size: 100,
      }),
    ).toThrow();
    expect(() =>
      validateAttachment({
        name: "grande.png",
        type: "image/png",
        size: MAX_ATTACHMENT_BYTES + 1,
      }),
    ).toThrow();
  });
});
