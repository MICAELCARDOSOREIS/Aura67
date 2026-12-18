import { describe, expect, it } from "vitest";
import {
  RECONNECT_POLICY,
  decideRecovery,
  initialReconnectState,
  reconnectDelayMs,
  reconnectLabel,
  reconnectReducer,
  type ReconnectState,
} from "./reconnect";

describe("backoff com jitter", () => {
  it("cresce exponencialmente até o teto, sorteado entre 0 e o teto da tentativa", () => {
    const top = () => 1;
    expect(reconnectDelayMs(0, { random: top })).toBe(1_000);
    expect(reconnectDelayMs(1, { random: top })).toBe(2_000);
    expect(reconnectDelayMs(3, { random: top })).toBe(8_000);
    expect(reconnectDelayMs(20, { random: top })).toBe(RECONNECT_POLICY.backoffCapMs);
    expect(reconnectDelayMs(5, { random: () => 0 })).toBe(0);
    expect(reconnectDelayMs(2, { random: () => 0.5 })).toBe(2_000);
  });
});

describe("decisão de recuperação", () => {
  it("conectado não faz nada; conectando aguarda", () => {
    expect(decideRecovery({ connectionState: "connected" }).action).toBe("nenhuma");
    expect(decideRecovery({ iceConnectionState: "checking" }).action).toBe("aguardar");
  });

  it("sem rede espera o online sem queimar tentativas nem derrubar a live", () => {
    const d = decideRecovery({ online: false, connectionState: "failed", iceRestartsTried: 9 });
    expect(d.action).toBe("esperar-rede");
    expect(d.status).toBe("sem-rede");
    expect(d.preserveLive).toBe(true);
  });

  it("disconnected tem tempo de graça antes do ICE restart", () => {
    const early = decideRecovery({ connectionState: "disconnected", disconnectedForMs: 1_000 });
    expect(early.action).toBe("aguardar");
    expect(early.delayMs).toBe(RECONNECT_POLICY.disconnectedGraceMs - 1_000);
    const late = decideRecovery({ connectionState: "disconnected", disconnectedForMs: 6_000, random: () => 0.5 });
    expect(late.action).toBe("ice-restart");
    expect(late.preserveLive).toBe(true);
  });

  it("failed: ICE restart primeiro, reentrar depois, desistir só no fim", () => {
    expect(decideRecovery({ connectionState: "failed", iceRestartsTried: 0 }).action).toBe("ice-restart");
    expect(decideRecovery({ connectionState: "failed", iceRestartsTried: 2 }).action).toBe("reentrar");
    const giveUp = decideRecovery({
      connectionState: "failed",
      iceRestartsTried: 2,
      rejoinsTried: RECONNECT_POLICY.maxRejoins,
    });
    expect(giveUp.action).toBe("desistir");
    expect(giveUp.reason).toMatch(/sala continua existindo/);
    // Tempo total esgotado também desiste, mesmo com tentativas sobrando.
    expect(
      decideRecovery({ connectionState: "failed", iceRestartsTried: 2, disconnectedForMs: 121_000 }).action,
    ).toBe("desistir");
  });

  it("closed reentra mantendo a live; nenhuma decisão encerra a transmissão", () => {
    const d = decideRecovery({ connectionState: "closed" });
    expect(d.action).toBe("reentrar");
    expect(d.preserveLive).toBe(true);
    for (const state of ["connected", "disconnected", "failed", "closed", "connecting"]) {
      expect(decideRecovery({ connectionState: state, disconnectedForMs: 60_000 }).preserveLive).toBe(true);
    }
  });
});

describe("máquina de estados", () => {
  it("caiu → reconectando; conectou zera contagens", () => {
    let s = reconnectReducer(initialReconnectState, { type: "caiu" }, 1_000);
    expect(s.status).toBe("reconectando");
    expect(s.downSinceMs).toBe(1_000);
    s = reconnectReducer(s, { type: "tentou-ice-restart" }, 7_000);
    expect(s.iceRestartsTried).toBe(1);
    expect(s.downSinceMs).toBe(1_000); // início da queda preservado
    s = reconnectReducer(s, { type: "conectou" }, 9_000);
    expect(s).toEqual(initialReconnectState);
  });

  it("offline não conta tentativa; online volta a reconectar com contagens", () => {
    let s = reconnectReducer(initialReconnectState, { type: "caiu" }, 0);
    s = reconnectReducer(s, { type: "tentou-ice-restart" }, 6_000);
    s = reconnectReducer(s, { type: "offline" }, 7_000);
    expect(s.status).toBe("sem-rede");
    expect(s.attempt).toBe(1);
    s = reconnectReducer(s, { type: "online" }, 30_000);
    expect(s.status).toBe("reconectando");
    expect(s.iceRestartsTried).toBe(1);
  });

  it("reentrar renova os ICE restarts disponíveis", () => {
    let s: ReconnectState = { ...initialReconnectState, status: "reconectando", iceRestartsTried: 2, downSinceMs: 0 };
    s = reconnectReducer(s, { type: "tentou-reentrar" }, 10_000);
    expect(s.rejoinsTried).toBe(1);
    expect(s.iceRestartsTried).toBe(0);
  });

  it("encerrado de propósito não é ressuscitado por evento de rede", () => {
    const closed = reconnectReducer(initialReconnectState, { type: "encerrou" }, 0);
    expect(reconnectReducer(closed, { type: "online" }, 1).status).toBe("encerrado");
    expect(reconnectReducer(closed, { type: "caiu" }, 1).status).toBe("encerrado");
  });

  it("rótulos em português calmo", () => {
    expect(reconnectLabel("reconectando")).toMatch(/live continua/);
    expect(reconnectLabel("sem-rede")).toMatch(/Sem internet/);
  });
});
