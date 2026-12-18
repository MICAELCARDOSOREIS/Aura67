/**
 * Facecam na live: com tela + câmera ligadas vão DOIS fluxos de vídeo por
 * peer — o principal (tela) e o da câmera, exibido em PiP sobre a tela.
 * Só câmera ou só tela continua usando apenas o fluxo principal, como
 * antes. O segundo transceiver só é criado quando os dois estão ligados
 * (renegociação pela sinalização existente) e depois é reaproveitado com
 * replaceTrack(null), sem renegociar a cada liga/desliga.
 *
 * Extraído de directCall.ts (limite de linhas); directCall reexporta tudo
 * para compatibilidade com quem já importava daqui.
 */
export function selectVideoTracks<
  T extends { kind?: string } = MediaStreamTrack,
>(screen: T | undefined, video: T | undefined) {
  return {
    main: screen ?? video ?? null,
    facecam: screen && video ? video : null,
    facecamActive: Boolean(screen && video),
  };
}
/** Qualidade modesta da facecam (~360p) para não pesar no upload do mesh. */
export function facecamEncoding(cameraHeight: number | undefined, viewers: number) {
  return {
    maxBitrate: viewers <= 2 ? 400_000 : viewers <= 4 ? 320_000 : viewers <= 8 ? 250_000 : 180_000,
    maxFramerate: viewers > 8 ? 15 : 24,
    scaleResolutionDownBy: cameraHeight ? Math.min(4, Math.max(1, cameraHeight / 360)) : 2,
  };
}
/** Texto humano do compartilhamento (nunca o label técnico da track). */
export function screenShareStatusText({ self, name, game = false, facecam = false }: {
  self: boolean; name?: string; game?: boolean; facecam?: boolean;
}) {
  const base = self
    ? game ? "Você está transmitindo seu jogo ao vivo" : "Você está compartilhando sua tela"
    : `${name?.trim() || "Alguém do canal"} está compartilhando a tela`;
  return facecam ? `${base}, com a câmera sobre a tela` : base;
}
/** Posição do PiP: x/y são âncoras 0..1 do espaço livre; size é % da largura. */
export type FacecamPipPosition = { x: number; y: number; size: number };
export const defaultFacecamPip: FacecamPipPosition = { x: 1, y: 1, size: 28 };
const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
export function clampFacecamPip(position: Partial<FacecamPipPosition>): FacecamPipPosition {
  return {
    x: clamp01(position.x ?? defaultFacecamPip.x),
    y: clamp01(position.y ?? defaultFacecamPip.y),
    size: Number.isFinite(position.size)
      ? Math.min(48, Math.max(16, position.size as number))
      : defaultFacecamPip.size,
  };
}
export function parseFacecamPip(raw: string | null): FacecamPipPosition {
  try { return clampFacecamPip(raw ? JSON.parse(raw) : {}); }
  catch { return { ...defaultFacecamPip }; }
}
/** Toque sem arrastar alterna o canto: inf. direito → inf. esquerdo → sup. esquerdo → sup. direito. */
export function nextFacecamPipCorner(position: FacecamPipPosition): FacecamPipPosition {
  const corners = [{ x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }];
  let nearest = 0;
  corners.forEach((corner, index) => {
    const d = Math.abs(corner.x - position.x) + Math.abs(corner.y - position.y);
    const best = Math.abs(corners[nearest].x - position.x) + Math.abs(corners[nearest].y - position.y);
    if (d < best) nearest = index;
  });
  return { ...position, ...corners[(nearest + 1) % corners.length] };
}
export function facecamPipFromDrag(start: FacecamPipPosition, dx: number, dy: number,
  freeWidth: number, freeHeight: number): FacecamPipPosition {
  return clampFacecamPip({ ...start,
    x: freeWidth > 0 ? start.x + dx / freeWidth : start.x,
    y: freeHeight > 0 ? start.y + dy / freeHeight : start.y });
}
export function facecamPipSizeFromDrag(start: FacecamPipPosition, dx: number,
  containerWidth: number): FacecamPipPosition {
  return clampFacecamPip({ ...start,
    size: containerWidth > 0 ? start.size + (dx / containerWidth) * 100 : start.size });
}
