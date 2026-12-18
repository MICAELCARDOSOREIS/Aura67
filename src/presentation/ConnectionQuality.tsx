"use client";
/**
 * Indicador de qualidade da conexão — componente puro, sem acoplar à chamada.
 * Recebe nível/motivo por props (domain/mediaQuality.assessConnection e
 * domain/reconnect alimentam) e só apresenta.
 *
 * Acessibilidade: nunca só cor — barrinhas (quantidade), símbolo e texto em
 * português dizem o mesmo. Mudanças são anunciadas com aria-live discreto
 * (polite + atomic; o leitor de tela só fala quando o texto muda). Compacto
 * para celular: barrinhas + rótulo curto; a explicação completa vai no
 * title/aria-label e, se `showReason`, em texto pequeno ao lado.
 */
import type { ConnectionLevel } from "../domain/mediaQuality";

export type ConnectionQualityLevel = ConnectionLevel | "reconectando" | "sem-rede";

export const connectionQualityMeta: Record<
  ConnectionQualityLevel,
  { label: string; explanation: string; bars: number; symbol: string; toneClass: string }
> = {
  boa: {
    label: "Conexão boa",
    explanation: "Áudio e vídeo devem fluir sem travar.",
    bars: 4,
    symbol: "✓",
    toneClass: "text-green",
  },
  oscilando: {
    label: "Conexão oscilando",
    explanation: "A rede está instável; a qualidade se ajusta sozinha para não travar.",
    bars: 3,
    symbol: "~",
    toneClass: "text-[#f5b544]",
  },
  fraca: {
    label: "Conexão fraca",
    explanation: "Vídeo reduzido para proteger o áudio.",
    bars: 2,
    symbol: "!",
    toneClass: "text-[#f5b544]",
  },
  critica: {
    label: "Conexão muito fraca",
    explanation: "Só o áudio está protegido agora; o vídeo volta quando a rede melhorar.",
    bars: 1,
    symbol: "!",
    toneClass: "text-red",
  },
  reconectando: {
    label: "Reconectando…",
    explanation: "A live continua aberta enquanto a conexão volta.",
    bars: 1,
    symbol: "↻",
    toneClass: "text-[#f5b544]",
  },
  "sem-rede": {
    label: "Sem internet",
    explanation: "Reconecta sozinho quando a rede voltar.",
    bars: 0,
    symbol: "×",
    toneClass: "text-red",
  },
};

export function ConnectionQuality({
  level,
  reason,
  compact = false,
  showReason = false,
  className = "",
}: {
  level: ConnectionQualityLevel;
  /** Motivo simples em português (ex.: assessment.reasons[0]). */
  reason?: string;
  compact?: boolean;
  showReason?: boolean;
  className?: string;
}) {
  const meta = connectionQualityMeta[level];
  const explanation = reason?.trim() ? reason.trim() : meta.explanation;
  const heights = [5, 8, 11, 14];
  return (
    <span
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={`${meta.label}. ${explanation}`}
      title={`${meta.label} — ${explanation}`}
      data-connection-level={level}
      className={`inline-flex items-center gap-1.5 ${compact ? "text-[11px]" : "text-xs"} ${className}`}
    >
      <span aria-hidden="true" className={`inline-flex items-end gap-[2px] ${meta.toneClass}`}>
        {heights.map((height, index) => (
          <span
            key={height}
            data-bar={index < meta.bars ? "on" : "off"}
            className="w-[3px] rounded-sm bg-current"
            style={{ height, opacity: index < meta.bars ? 1 : 0.25 }}
          />
        ))}
      </span>
      <span aria-hidden="true" className={`font-semibold ${meta.toneClass}`}>
        {meta.symbol}
      </span>
      <span className={compact ? "sr-only min-[420px]:not-sr-only" : undefined}>{meta.label}</span>
      {showReason && !compact ? <span className="text-muted">{explanation}</span> : null}
    </span>
  );
}
