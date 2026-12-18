/**
 * PiP do sistema e economia em segundo plano — helpers com feature-detect.
 *
 * O que é viável de verdade (resumo honesto para o coordenador):
 *  - Vídeo PiP clássico (`video.requestPictureInPicture`): Chrome/Edge,
 *    Safari (macOS/iOS) e Firefox (botão próprio). Exige gesto da pessoa ou
 *    o "auto-PiP" abaixo; no Android/Chrome funciona para vídeo em reprodução.
 *  - Document PiP (`documentPictureInPicture.requestWindow`): só Chrome/Edge
 *    desktop recentes; permite HTML (chat + vídeo), mas não existe no celular.
 *  - Auto-PiP ao trocar de app/aba: `navigator.mediaSession.setActionHandler
 *    ("enterpictureinpicture", …)` (Chrome desktop/Android) — o sistema chama
 *    quando a pessoa sai; sem isso, sair do app pausa a imagem (o áudio de
 *    uma chamada WebRTC continua enquanto a aba/processo viver).
 *  - `visibilitychange`: sempre disponível. É a alavanca de economia: aba
 *    oculta → teto de qualidade (domain/mediaQuality.hiddenCapLevel), pausar
 *    prévia local e renderização remota, manter o áudio. Quem transmite tela
 *    continua capturando com a aba oculta no desktop; no celular, trocar de
 *    app pode suspender a captura conforme o sistema — nada aqui promete o
 *    contrário.
 *
 * Nenhuma função lança: tudo retorna resultado tipado para a UI decidir.
 */
import { hiddenCapLevel, type TransmissionKind } from "../domain/mediaQuality";

export type PipSupport = {
  videoPip: boolean;
  documentPip: boolean;
  autoPip: boolean;
};

type VideoLike = {
  requestPictureInPicture?: () => Promise<unknown>;
  disablePictureInPicture?: boolean;
};

type DocumentLike = {
  pictureInPictureEnabled?: boolean;
  pictureInPictureElement?: unknown;
  exitPictureInPicture?: () => Promise<void>;
  hidden?: boolean;
  visibilityState?: string;
  addEventListener?: (type: string, cb: () => void) => void;
  removeEventListener?: (type: string, cb: () => void) => void;
};

type WindowLike = {
  documentPictureInPicture?: {
    requestWindow: (opts?: { width?: number; height?: number }) => Promise<unknown>;
  };
  navigator?: {
    mediaSession?: {
      setActionHandler: (action: string, handler: (() => void) | null) => void;
    };
  };
};

function defaultDocument(): DocumentLike | undefined {
  return typeof document !== "undefined" ? (document as DocumentLike) : undefined;
}
function defaultWindow(): WindowLike | undefined {
  return typeof window !== "undefined" ? (window as unknown as WindowLike) : undefined;
}

export function pipSupport(
  doc: DocumentLike | undefined = defaultDocument(),
  win: WindowLike | undefined = defaultWindow(),
): PipSupport {
  return {
    videoPip: Boolean(doc?.pictureInPictureEnabled),
    documentPip: typeof win?.documentPictureInPicture?.requestWindow === "function",
    autoPip: typeof win?.navigator?.mediaSession?.setActionHandler === "function",
  };
}

export type PipResult =
  | { ok: true; mode: "video" | "document" }
  | { ok: false; reason: string };

/** Pede PiP para um <video>. Chamar a partir de gesto da pessoa. */
export async function requestVideoPip(
  video: VideoLike | null | undefined,
  doc: DocumentLike | undefined = defaultDocument(),
): Promise<PipResult> {
  if (!video || typeof video.requestPictureInPicture !== "function" || !doc?.pictureInPictureEnabled) {
    return { ok: false, reason: "Este navegador não oferece janela flutuante para vídeo." };
  }
  if (video.disablePictureInPicture) {
    return { ok: false, reason: "A janela flutuante está desativada para este vídeo." };
  }
  try {
    await video.requestPictureInPicture();
    return { ok: true, mode: "video" };
  } catch {
    return { ok: false, reason: "Não foi possível abrir a janela flutuante agora." };
  }
}

/** Document PiP (Chrome/Edge desktop): janela com HTML da própria página. */
export async function requestDocumentPip(
  opts: { width?: number; height?: number } = {},
  win: WindowLike | undefined = defaultWindow(),
): Promise<PipResult & { pipWindow?: unknown }> {
  const api = win?.documentPictureInPicture;
  if (!api || typeof api.requestWindow !== "function") {
    return { ok: false, reason: "Janela flutuante completa só existe no Chrome/Edge de computador." };
  }
  try {
    const pipWindow = await api.requestWindow({
      width: opts.width ?? 360,
      height: opts.height ?? 240,
    });
    return { ok: true, mode: "document", pipWindow };
  } catch {
    return { ok: false, reason: "Não foi possível abrir a janela flutuante agora." };
  }
}

export async function exitPip(
  doc: DocumentLike | undefined = defaultDocument(),
): Promise<boolean> {
  if (!doc?.pictureInPictureElement || typeof doc.exitPictureInPicture !== "function") return false;
  try {
    await doc.exitPictureInPicture();
    return true;
  } catch {
    return false;
  }
}

/**
 * Registra o auto-PiP: quando a pessoa troca de aba/app, o sistema pede a
 * janela flutuante e o handler abre o PiP do vídeo principal. Retorna função
 * para desregistrar. Sem suporte, retorna null (sem erro).
 */
export function registerAutoPip(
  getVideo: () => VideoLike | null | undefined,
  win: WindowLike | undefined = defaultWindow(),
  doc: DocumentLike | undefined = defaultDocument(),
): (() => void) | null {
  const mediaSession = win?.navigator?.mediaSession;
  if (!mediaSession || typeof mediaSession.setActionHandler !== "function") return null;
  try {
    mediaSession.setActionHandler("enterpictureinpicture", () => {
      void requestVideoPip(getVideo(), doc);
    });
  } catch {
    return null;
  }
  return () => {
    try {
      mediaSession.setActionHandler("enterpictureinpicture", null);
    } catch {
      /* já desregistrado */
    }
  };
}

/* ------------------------------------------------- segundo plano / economia */

export type HiddenMediaPolicy = {
  /** Teto de degrau para quem transmite (domain/mediaQuality). */
  capLevel: number;
  /** Pausar a prévia local (ninguém está vendo; poupa CPU/bateria). */
  pauseLocalPreview: boolean;
  /** Pausar a renderização dos vídeos remotos, mantendo o áudio. */
  pauseRemoteRendering: boolean;
  /** Áudio nunca pausa por visibilidade. */
  keepAudio: true;
  reason: string;
};

/**
 * Política pura para visibilitychange. Transmitindo: reduz o degrau (facecam
 * pausa primeiro) mas a live continua. Assistindo: para de desenhar vídeo e
 * mantém o áudio — voltar à aba retoma tudo.
 */
export function hiddenMediaPolicy(input: {
  hidden: boolean;
  transmitting: TransmissionKind | null;
}): HiddenMediaPolicy {
  if (!input.hidden) {
    return {
      capLevel: 0,
      pauseLocalPreview: false,
      pauseRemoteRendering: false,
      keepAudio: true,
      reason: "App visível: qualidade normal.",
    };
  }
  if (input.transmitting) {
    return {
      capLevel: hiddenCapLevel(input.transmitting, true),
      pauseLocalPreview: true,
      pauseRemoteRendering: true,
      keepAudio: true,
      reason: "Em segundo plano: vídeo reduzido para economizar, live e áudio continuam.",
    };
  }
  return {
    capLevel: 0,
    pauseLocalPreview: true,
    pauseRemoteRendering: true,
    keepAudio: true,
    reason: "Em segundo plano: só o áudio, para economizar bateria e dados.",
  };
}

/** Observa visibilitychange; retorna função para cancelar. */
export function onVisibilityChange(
  callback: (hidden: boolean) => void,
  doc: DocumentLike | undefined = defaultDocument(),
): () => void {
  if (!doc || typeof doc.addEventListener !== "function") return () => {};
  const handler = () => callback(doc.hidden === true || doc.visibilityState === "hidden");
  doc.addEventListener("visibilitychange", handler);
  return () => doc.removeEventListener?.("visibilitychange", handler);
}
