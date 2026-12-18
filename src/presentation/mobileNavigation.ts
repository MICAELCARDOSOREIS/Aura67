/**
 * Gestos da gaveta de navegação no celular (rail + sidebar).
 * Funções puras para poder testar sem montar a tela inteira.
 */

/** Gesto horizontal dominante o bastante para fechar a gaveta deslizando. */
export function shouldCloseDrawer(deltaX: number, deltaY: number): boolean {
  return deltaX < -64 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5;
}

/** Gesto a partir da borda esquerda para abrir a gaveta deslizando. */
export function shouldOpenDrawer(
  startX: number,
  deltaX: number,
  deltaY: number,
): boolean {
  return (
    startX <= 24 && deltaX > 64 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5
  );
}
