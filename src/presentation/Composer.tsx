import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type RefObject,
} from "react";
import {
  LoaderCircle,
  Paperclip,
  PlusCircle,
  SendHorizontal,
  Smile,
} from "lucide-react";
import { Button } from "./button";
import type { Draft } from "../domain/chat";

/** Tipos aceitos no anexo, no arrastar-e-soltar e ao colar. */
export const ACCEPTED_FILE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
] as const;

/**
 * Quanto o teclado virtual cobre da parte inferior da janela.
 * `100dvh` nem sempre encolhe com o teclado (iOS), mas o
 * visualViewport encolhe; a diferença é o espaço a compensar para
 * o compositor não ficar escondido atrás do teclado.
 */
export function keyboardInset(
  innerHeight: number,
  viewportHeight: number,
  viewportOffsetTop: number,
): number {
  return Math.max(
    0,
    Math.round(innerHeight - viewportHeight - viewportOffsetTop),
  );
}

export function isAcceptedFile(file: { type: string }): boolean {
  return (ACCEPTED_FILE_TYPES as readonly string[]).includes(file.type);
}

const ACCEPTED_LABEL = "PNG, JPEG, WebP, GIF, PDF ou TXT";

type DragState = "accepted" | "rejected" | null;

export function Composer({
  user,
  room,
  direct,
  title,
  text,
  edit,
  submit,
  sending,
  uploading,
  onFile,
  inputRef,
  shouldStick,
  setFilter,
}: {
  user: string;
  room: Draft["room"];
  direct: boolean;
  title: string;
  text: string;
  edit: (value: string) => void;
  submit: () => void;
  sending: boolean;
  uploading: boolean;
  onFile: (file: File) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  shouldStick: RefObject<boolean>;
  setFilter: (value: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [dragState, setDragState] = useState<DragState>(null);
  const [notice, setNotice] = useState("");
  const [kbInset, setKbInset] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const dragDepth = useRef(0);
  const canAttach = user !== "local" && !uploading && !sending;
  const hintId = `composer-hint-${room}`;
  const counterId = `composer-counter-${room}`;
  const showCounter = text.length >= 1800;

  // Teclado virtual: acompanha o visualViewport e levanta o
  // compositor acima do teclado (ver keyboardInset).
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () =>
      setKbInset(
        keyboardInset(window.innerHeight, viewport.height, viewport.offsetTop),
      );
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  // Com o teclado aberto e o campo focado, garante o compositor visível.
  useEffect(() => {
    if (kbInset > 0 && document.activeElement === inputRef.current) {
      formRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [kbInset, inputRef]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Ctrl+Shift+A anexa, Ctrl+Shift+E abre o seletor de emoji.
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
      if (document.querySelector("dialog[open]")) return;
      const key = event.key.toLowerCase();
      if (key === "a" && canAttach) {
        event.preventDefault();
        fileInput.current?.click();
      } else if (key === "e" && !sending) {
        event.preventDefault();
        const picker = document.getElementById("chat-emoji");
        if (picker) {
          if (picker.matches(":popover-open")) picker.hidePopover();
          else picker.showPopover();
        }
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [canAttach, sending]);

  function dragKind(event: DragEvent): DragState {
    if (!event.dataTransfer.types.includes("Files")) return null;
    if (!canAttach) return "rejected";
    const items = [...event.dataTransfer.items].filter(
      (item) => item.kind === "file",
    );
    if (items.length && !items.some((item) => isAcceptedFile(item))) {
      return "rejected";
    }
    return "accepted";
  }

  function handleDragEnter(event: DragEvent) {
    const kind = dragKind(event);
    if (!kind) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragState(kind);
  }

  function handleDragOver(event: DragEvent) {
    const kind = dragKind(event);
    if (!kind) return;
    // Sem preventDefault o navegador abre o arquivo em vez de soltar aqui.
    event.preventDefault();
    event.dataTransfer.dropEffect = kind === "accepted" ? "copy" : "none";
    setDragState(kind);
  }

  function handleDragLeave(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragState(null);
  }

  function handleDrop(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragState(null);
    if (!canAttach) {
      setNotice(
        user === "local"
          ? "Envio de arquivos indisponível nesta conta."
          : "Aguarde o envio atual terminar para anexar outro arquivo.",
      );
      return;
    }
    const file = [...event.dataTransfer.files].find(isAcceptedFile);
    if (file) {
      setNotice(`Enviando ${file.name}…`);
      onFile(file);
    } else {
      setNotice(`Tipo de arquivo não aceito. Envie ${ACCEPTED_LABEL}.`);
    }
  }

  const emojiGroups: [string, string[]][] = [
    [
      "Carinhas",
      [
        "😀",
        "😂",
        "🥰",
        "😎",
        "😅",
        "🥹",
        "🤔",
        "👀",
        "😴",
        "🤯",
        "🥳",
        "😇",
        "🙃",
        "😉",
        "😍",
        "🤣",
      ],
    ],
    [
      "Gestos",
      ["👍", "👎", "🙌", "👏", "🙏", "💪", "🤝", "✌️", "🫶", "👋", "🤙", "🖖"],
    ],
    [
      "Corações e festa",
      [
        "❤️",
        "🧡",
        "💛",
        "💚",
        "💙",
        "💜",
        "🖤",
        "🎉",
        "🎊",
        "✨",
        "🔥",
        "⭐",
        "💯",
        "🏆",
      ],
    ],
    [
      "Diversão",
      [
        "🎮",
        "🎧",
        "🎵",
        "🎬",
        "⚽",
        "🏀",
        "🎲",
        "🃏",
        "🎸",
        "📚",
        "☕",
        "🍕",
        "🚀",
        "🌙",
      ],
    ],
  ];
  const emojiTerm = emojiSearch.trim().toLocaleLowerCase("pt-BR");
  const visibleGroups = emojiGroups
    .map(
      ([label, list]) =>
        [
          label,
          emojiTerm
            ? list.filter(
                (e) =>
                  label.toLocaleLowerCase("pt-BR").includes(emojiTerm) ||
                  e.includes(emojiTerm),
              )
            : list,
        ] as [string, string[]],
    )
    .filter(([, list]) => list.length > 0);
  const ghostButton =
    "min-h-11 min-w-11 flex-none rounded-xl text-quiet transition-colors hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan disabled:opacity-50 max-[800px]:min-h-12 max-[800px]:min-w-12";
  return (
    <form
      ref={formRef}
      data-keyboard-open={kbInset > 0}
      style={
        {
          "--keyboard-inset": `${kbInset}px`,
          marginBottom: `calc(max(var(--composer-bottom, 10px), env(safe-area-inset-bottom)) + ${kbInset}px)`,
        } as CSSProperties
      }
      aria-label={
        direct
          ? `Compositor de mensagem para ${title}`
          : `Compositor de mensagem em ${title}`
      }
      className={`message-composer composer relative mx-3 mb-[max(16px,env(safe-area-inset-bottom))] flex flex-none flex-col rounded-2xl border bg-[#2c2d35] shadow-[0_8px_28px_#00000040] transition-[border-color,box-shadow] duration-150 focus-within:border-cyan/70 focus-within:ring-2 focus-within:ring-cyan/25 sm:mx-4 sm:mb-[max(22px,env(safe-area-inset-bottom))] ${
        dragState === "accepted"
          ? "border-cyan"
          : dragState === "rejected"
            ? "border-red-400/70"
            : "border-[#42444f]"
      }`}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) {
          shouldStick.current = true;
          setFilter("");
          inputRef.current?.focus();
        }
        submit();
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Região viva: anuncia arrastar, colar e recusas sem mover o foco. */}
      <p className="sr-only" role="status" aria-live="polite">
        {dragState === "accepted"
          ? "Solte o arquivo para enviar."
          : dragState === "rejected"
            ? `Arquivo não aceito aqui. Envie ${ACCEPTED_LABEL}.`
            : notice}
      </p>
      {dragState && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-[inherit] border-2 border-dashed bg-canvas/85 backdrop-blur-[2px] ${
            dragState === "accepted" ? "border-cyan" : "border-red-400/80"
          }`}
        >
          <div className="flex flex-col items-center gap-1 px-4 text-center">
            <Paperclip
              size={26}
              className={
                dragState === "accepted" ? "text-cyan" : "text-red-300"
              }
            />
            <strong className="text-base font-semibold text-ink">
              {dragState === "accepted"
                ? "Solte para enviar"
                : "Tipo de arquivo não aceito"}
            </strong>
            <span className="text-sm text-quiet">
              {canAttach
                ? ACCEPTED_LABEL
                : user === "local"
                  ? "Envio de arquivos indisponível nesta conta"
                  : "Aguarde o envio atual terminar"}
            </span>
          </div>
        </div>
      )}
      <div className="flex items-end gap-1 py-1 pl-1.5 pr-1.5 max-[800px]:gap-0.5 sm:pl-3">
        {user !== "local" && (
          <>
            <input
              ref={fileInput}
              type="file"
              hidden
              accept={ACCEPTED_FILE_TYPES.join(",")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onFile(file);
                  if (fileInput.current) fileInput.current.value = "";
                }
              }}
            />
            <Button
              type="button"
              variant="ghost"
              className={ghostButton}
              aria-label="Anexar arquivo"
              title="Anexar arquivo (Ctrl+Shift+A)"
              aria-keyshortcuts="Control+Shift+a Meta+Shift+a"
              disabled={uploading || sending}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? (
                <LoaderCircle
                  size={23}
                  className="animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <PlusCircle size={23} aria-hidden="true" />
              )}
            </Button>
          </>
        )}
        <div className="composer-field flex min-w-0 flex-1 flex-col gap-0.5">
          <label className="sr-only" htmlFor={`message-${room}`}>
            Mensagem
          </label>
          <textarea
            className="max-h-[min(30dvh,204px)] min-h-11 w-full resize-none overflow-y-auto bg-transparent py-2.5 text-base leading-6 text-ink placeholder:text-[#bfc2ca] focus-visible:outline-none max-[800px]:min-h-12 max-[800px]:py-3"
            rows={1}
            enterKeyHint="send"
            spellCheck
            aria-describedby={showCounter ? `${hintId} ${counterId}` : hintId}
            autoComplete="off"
            autoCapitalize="sentences"
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            onPaste={(e) => {
              const file = [...e.clipboardData.files].find(isAcceptedFile);
              if (!file) return;
              if (!canAttach) {
                setNotice(
                  user === "local"
                    ? "Envio de arquivos indisponível nesta conta."
                    : "Aguarde o envio atual terminar para colar outro arquivo.",
                );
                return;
              }
              e.preventDefault();
              setNotice(`Enviando ${file.name || "imagem colada"}…`);
              onFile(file);
            }}
            ref={inputRef}
            id={`message-${room}`}
            placeholder={
              direct ? "Mensagem para @" + title : "Escreva em #" + title
            }
            maxLength={2000}
            readOnly={sending}
            aria-busy={sending}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
        </div>
        {showCounter && (
          <small
            id={counterId}
            role="status"
            className={`remaining flex-none pb-3 text-xs tabular-nums ${
              2000 - text.length <= 50
                ? "font-semibold text-amber-300"
                : "text-faint"
            }`}
          >
            {2000 - text.length}
            <span className="sr-only"> caracteres restantes</span>
          </small>
        )}
        <Button
          type="button"
          variant="ghost"
          className={ghostButton}
          aria-label="Inserir emoji"
          title="Inserir emoji (Ctrl+Shift+E)"
          aria-keyshortcuts="Control+Shift+e Meta+Shift+e"
          aria-haspopup="true"
          disabled={sending}
          popoverTarget="chat-emoji"
        >
          <Smile size={23} aria-hidden="true" />
        </Button>
        <div
          id="chat-emoji"
          popover="auto"
          className="emoji-picker w-[min(340px,calc(100vw-24px))] rounded-2xl border border-line bg-sidebar p-3 shadow-[var(--shadow-pop)] max-[800px]:w-[calc(100vw-16px)]"
        >
          <input
            type="search"
            value={emojiSearch}
            onChange={(e) => setEmojiSearch(e.target.value)}
            placeholder="Buscar categoria (ex.: festa, gestos)"
            aria-label="Buscar emoji por categoria"
            className="mb-2 min-h-11 w-full rounded-lg bg-input px-3 text-sm text-ink placeholder:text-faint focus-visible:outline-2 focus-visible:outline-cyan max-[800px]:min-h-12 max-[800px]:text-base"
          />
          <div className="max-h-64 overflow-y-auto overscroll-contain max-[800px]:max-h-[min(46dvh,320px)]">
            {visibleGroups.map(([label, list]) => (
              <section key={label} aria-label={label}>
                <h3 className="mb-1 mt-2 text-[11px] font-bold uppercase tracking-wide text-faint">
                  {label}
                </h3>
                <div className="emoji-list grid grid-cols-7 gap-0.5 min-[420px]:grid-cols-8">
                  {list.map((emoji) => (
                    <button
                      type="button"
                      key={emoji}
                      aria-label={"Inserir " + emoji}
                      className="grid size-11 place-items-center rounded-lg text-xl transition-[background-color,transform] duration-100 hover:scale-110 hover:bg-hover focus-visible:outline-2 focus-visible:outline-cyan disabled:opacity-40 disabled:hover:scale-100"
                      disabled={text.length + emoji.length > 2000}
                      onClick={(e) => {
                        const field = inputRef.current;
                        const start = field?.selectionStart ?? text.length;
                        const end = field?.selectionEnd ?? start;
                        edit(text.slice(0, start) + emoji + text.slice(end));
                        e.currentTarget
                          .closest<HTMLElement>("[popover]")
                          ?.hidePopover();
                        field?.focus();
                        requestAnimationFrame(() =>
                          field?.setSelectionRange(
                            start + emoji.length,
                            start + emoji.length,
                          ),
                        );
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {visibleGroups.length === 0 && (
              <p className="py-3 text-center text-sm text-quiet" role="status">
                Nenhuma categoria encontrada.
              </p>
            )}
          </div>
        </div>
        <button
          type="submit"
          aria-label="Enviar mensagem"
          title="Enviar mensagem (Enter)"
          aria-keyshortcuts="Enter"
          className={`grid min-h-11 min-w-11 flex-none place-items-center rounded-xl transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan active:scale-95 max-[800px]:min-h-12 max-[800px]:min-w-12 ${
            text.trim() && !sending
              ? "bg-accent-strong text-white shadow-[0_6px_16px_rgb(88_101_242/35%)] hover:bg-accent"
              : "bg-transparent text-faint"
          } disabled:bg-transparent disabled:text-faint disabled:opacity-60`}
          disabled={!text.trim() || sending}
        >
          {sending ? (
            <LoaderCircle
              size={21}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : (
            <SendHorizontal size={21} aria-hidden="true" />
          )}
        </button>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 pb-1.5 max-[800px]:sr-only">
        <p id={hintId} className="text-[11px] leading-4 text-faint">
          Enter envia · Shift+Enter nova linha
          {user !== "local" && " · arraste ou cole um arquivo"} · Ctrl+/ atalhos
        </p>
        {uploading && (
          <p
            className="flex items-center gap-1.5 text-[11px] font-medium text-cyan"
            role="status"
          >
            <LoaderCircle
              size={13}
              className="animate-spin"
              aria-hidden="true"
            />
            Enviando arquivo…
          </p>
        )}
      </div>
    </form>
  );
}
