import { useRef, type PointerEvent } from "react";
import { cx } from "../ui";

/**
 * Bottom-sheet no celular (<= 640px): largura total, encostado embaixo,
 * cantos superiores arredondados e teto abaixo da área segura superior.
 * Combinar com as classes de geometria de desktop de cada diálogo; os
 * utilitários `max-[640px]:` vencem os de base na cascata do Tailwind.
 * O elemento arrastável precisa de `data-sheet` para o gesto abaixo.
 */
export const sheetClass =
  "max-[640px]:inset-x-0 max-[640px]:top-auto max-[640px]:bottom-0 " +
  "max-[640px]:m-0 max-[640px]:w-full max-[640px]:max-w-none " +
  "max-[640px]:rounded-t-3xl max-[640px]:rounded-b-none " +
  "max-[640px]:border-x-0 max-[640px]:border-b-0 " +
  "max-[640px]:max-h-[calc(100dvh-max(12px,env(safe-area-inset-top)))]";

/**
 * Arrastar a alça para baixo fecha a folha (limiar de 72px); arrastar
 * pouco devolve a folha ao lugar. É um atalho de gesto: fechar continua
 * disponível no botão, no Esc e no toque fora, então a alça é decorativa
 * para leitores de tela. Sem transição própria: com movimento reduzido
 * nada anima além do dedo da pessoa.
 */
export function useSheetDrag(close: () => void) {
  const startY = useRef<number | null>(null);
  const dy = useRef(0);

  function sheetOf(event: PointerEvent<HTMLElement>) {
    return event.currentTarget.closest<HTMLElement>("[data-sheet]");
  }
  function finish(event: PointerEvent<HTMLElement>, commit: boolean) {
    const sheet = sheetOf(event);
    if (sheet) sheet.style.transform = "";
    const shouldClose = commit && dy.current > 72;
    startY.current = null;
    dy.current = 0;
    if (shouldClose) close();
  }

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      startY.current = event.clientY;
      dy.current = 0;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (startY.current === null) return;
      dy.current = Math.max(0, event.clientY - startY.current);
      const sheet = sheetOf(event);
      if (sheet) sheet.style.transform = `translateY(${dy.current}px)`;
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (startY.current !== null) finish(event, true);
    },
    onPointerCancel(event: PointerEvent<HTMLElement>) {
      if (startY.current !== null) finish(event, false);
    },
  };
}

/** Alça visual de arrastar; só aparece na faixa em que há folha inferior. */
export function SheetHandle({
  drag,
  until = "640",
}: {
  drag: ReturnType<typeof useSheetDrag>;
  until?: "640" | "1100";
}) {
  return (
    <div
      aria-hidden="true"
      {...drag}
      className={cx(
        "sheet-handle hidden h-8 flex-none cursor-grab touch-none items-start justify-center pt-2.5 active:cursor-grabbing",
        until === "1100" ? "max-[1100px]:flex" : "max-[640px]:flex",
      )}
    >
      <span className="h-1.5 w-12 rounded-full bg-active" />
    </div>
  );
}
