import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectionQuality, connectionQualityMeta } from "./ConnectionQuality";

const html = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>);

describe("ConnectionQuality", () => {
  it("todos os níveis têm rótulo e explicação em português", () => {
    for (const meta of Object.values(connectionQualityMeta)) {
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.explanation.length).toBeGreaterThan(10);
    }
    expect(connectionQualityMeta.boa.bars).toBe(4);
    expect(connectionQualityMeta["sem-rede"].bars).toBe(0);
  });

  it("não é só cor: barrinhas, símbolo, texto e aria-live discreto", () => {
    const out = html(<ConnectionQuality level="fraca" />);
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain("Conexão fraca");
    expect(out).toContain("Vídeo reduzido para proteger o áudio");
    expect(out.match(/data-bar="on"/g)).toHaveLength(2);
    expect(out.match(/data-bar="off"/g)).toHaveLength(2);
  });

  it("motivo vindo por props substitui a explicação padrão", () => {
    const out = html(
      <ConnectionQuality level="oscilando" reason="A rede está perdendo dados no caminho." showReason />,
    );
    expect(out).toContain("A rede está perdendo dados no caminho.");
    expect(out).toContain('data-connection-level="oscilando"');
  });

  it("compacto mantém o rótulo acessível mesmo escondendo em tela estreita", () => {
    const out = html(<ConnectionQuality level="reconectando" compact />);
    expect(out).toContain('aria-label="Reconectando…. A live continua aberta enquanto a conexão volta."');
    expect(out).toContain("sr-only");
  });
});
