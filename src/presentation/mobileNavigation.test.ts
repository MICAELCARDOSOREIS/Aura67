import { describe, expect, it } from "vitest";
import { shouldCloseDrawer, shouldOpenDrawer } from "./mobileNavigation";
import { keyboardInset } from "./Composer";

describe("gestos da gaveta de navegação", () => {
  it("fecha deslizando para a esquerda com gesto horizontal dominante", () => {
    expect(shouldCloseDrawer(-120, 10)).toBe(true);
    expect(shouldCloseDrawer(-65, 40)).toBe(true);
  });

  it("não fecha com gesto curto, para a direita ou mais vertical", () => {
    expect(shouldCloseDrawer(-40, 0)).toBe(false);
    expect(shouldCloseDrawer(120, 0)).toBe(false);
    expect(shouldCloseDrawer(-80, 90)).toBe(false);
  });

  it("abre deslizando da borda esquerda para a direita", () => {
    expect(shouldOpenDrawer(8, 120, 12)).toBe(true);
    expect(shouldOpenDrawer(24, 65, 0)).toBe(true);
  });

  it("não abre fora da borda, com gesto curto ou mais vertical", () => {
    expect(shouldOpenDrawer(80, 140, 0)).toBe(false);
    expect(shouldOpenDrawer(8, 40, 0)).toBe(false);
    expect(shouldOpenDrawer(8, 90, 100)).toBe(false);
  });
});

describe("keyboardInset (teclado virtual)", () => {
  it("mede quanto o teclado cobre da parte inferior", () => {
    // Janela de 740px, viewport visível de 440px: teclado de 300px.
    expect(keyboardInset(740, 440, 0)).toBe(300);
  });

  it("desconta o deslocamento do viewport visual", () => {
    expect(keyboardInset(740, 440, 60)).toBe(240);
  });

  it("sem teclado, o espaço a compensar é zero", () => {
    expect(keyboardInset(740, 740, 0)).toBe(0);
    expect(keyboardInset(740, 760, 0)).toBe(0);
  });
});
