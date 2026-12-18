import { useRef, useState, type RefObject } from "react";
import { PlusCircle, SendHorizontal, Smile } from "lucide-react";
import { Button } from "./button";
import type { Draft } from "../domain/chat";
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
  const emojiGroups: [string, string[]][] = [
    ["Carinhas", ["😀","😂","🥰","😎","😅","🥹","🤔","👀","😴","🤯","🥳","😇","🙃","😉","😍","🤣"]],
    ["Gestos", ["👍","👎","🙌","👏","🙏","💪","🤝","✌️","🫶","👋","🤙","🖖"]],
    ["Corações e festa", ["❤️","🧡","💛","💚","💙","💜","🖤","🎉","🎊","✨","🔥","⭐","💯","🏆"]],
    ["Diversão", ["🎮","🎧","🎵","🎬","⚽","🏀","🎲","🃏","🎸","📚","☕","🍕","🚀","🌙"]],
  ];
  const emojiTerm = emojiSearch.trim().toLocaleLowerCase("pt-BR");
  const visibleGroups = emojiGroups
    .map(([label, list]) => [label, emojiTerm ? list.filter((e) => label.toLocaleLowerCase("pt-BR").includes(emojiTerm) || e.includes(emojiTerm)) : list] as [string, string[]])
    .filter(([, list]) => list.length > 0);
  return (
    <form
      className="message-composer composer mx-4 mb-[max(22px,env(safe-area-inset-bottom))] flex flex-none items-center gap-[3px] rounded-[14px] border border-[#42444f] bg-[#2c2d35] py-[5px] pl-4 pr-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) {
          shouldStick.current = true;
          setFilter("");
          inputRef.current?.focus();
        }
        submit();
      }}
    >
      {user !== "local" && (
        <>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain"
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
            aria-label="Anexar arquivo"
            disabled={uploading || sending}
            onClick={() => fileInput.current?.click()}
          >
            <PlusCircle size={23} />
          </Button>
        </>
      )}
      <div className="composer-field flex min-w-0 flex-1 flex-col gap-0.5">
        <label className="sr-only" htmlFor={`message-${room}`}>
          Mensagem
        </label>
        <textarea
          className="max-h-[min(30dvh,204px)] min-h-11 w-full resize-none bg-transparent py-2.5 text-base leading-6 text-ink placeholder:text-[#bfc2ca] focus-visible:outline-none"
          rows={1}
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
          ref={inputRef}
          id={`message-${room}`}
          placeholder={
            direct ? "Mensagem para @" + title : "Escreva em #" + title
          }
          maxLength={2000}
          readOnly={sending}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
      </div>
      {text.length >= 1800 && (
        <small className="remaining">{2000 - text.length}</small>
      )}
      <Button
        type="button"
        variant="ghost"
        aria-label="Inserir emoji"
        title="Inserir emoji"
        disabled={sending}
        popoverTarget="chat-emoji"
      >
        <Smile size={23} />
      </Button>
      <div id="chat-emoji" popover="auto" className="emoji-picker w-[min(340px,calc(100vw-24px))] rounded-2xl border border-line bg-sidebar p-3 shadow-[var(--shadow-pop)]">
        <input
          type="search"
          value={emojiSearch}
          onChange={(e) => setEmojiSearch(e.target.value)}
          placeholder="Buscar categoria (ex.: festa, gestos)"
          aria-label="Buscar emoji por categoria"
          className="mb-2 min-h-10 w-full rounded-lg bg-input px-3 text-sm text-ink placeholder:text-faint focus-visible:outline-2 focus-visible:outline-cyan"
        />
        <div className="max-h-64 overflow-y-auto">
          {visibleGroups.map(([label, list]) => (
            <section key={label} aria-label={label}>
              <h3 className="mb-1 mt-2 text-[11px] font-bold uppercase tracking-wide text-faint">{label}</h3>
              <div className="emoji-list grid grid-cols-8 gap-0.5">
                {list.map((emoji) => (
                  <button
                    type="button"
                    key={emoji}
                    aria-label={"Inserir " + emoji}
                    className="grid size-9 place-items-center rounded-md text-xl transition-colors hover:bg-hover max-[800px]:size-11"
                    disabled={text.length + emoji.length > 2000}
                    onClick={(e) => {
                      const field = inputRef.current;
                      const start = field?.selectionStart ?? text.length;
                      const end = field?.selectionEnd ?? start;
                      edit(text.slice(0, start) + emoji + text.slice(end));
                      e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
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
      <Button
        aria-label="Enviar mensagem"
        title="Enviar mensagem (Enter)"
        className="disabled:bg-transparent disabled:text-faint disabled:opacity-60"
        disabled={!text.trim() || sending}
      >
        <SendHorizontal size={21} />
      </Button>
    </form>
  );
}
