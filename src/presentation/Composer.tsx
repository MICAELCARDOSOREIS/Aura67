import { useRef, type RefObject } from "react";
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
  return (
    <form
      className="message-composer composer"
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
      <div className="composer-field">
        <label className="sr-only" htmlFor={`message-${room}`}>
          Mensagem
        </label>
        <textarea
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
      <div id="chat-emoji" popover="auto" className="emoji-list">
        {[
          "😀",
          "😂",
          "🥰",
          "😎",
          "😅",
          "🥹",
          "🤔",
          "👀",
          "👍",
          "🙌",
          "❤️",
          "🎉",
          "🔥",
          "✨",
          "🎮",
          "🎧",
        ].map((emoji) => (
          <button
            type="button"
            key={emoji}
            disabled={text.length + emoji.length > 2000}
            onClick={(e) => {
              const field = inputRef.current;
              const start = field?.selectionStart ?? text.length;
              const end = field?.selectionEnd ?? start;
              edit(text.slice(0, start) + emoji + text.slice(end));
              e.currentTarget.parentElement?.hidePopover();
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
      <Button
        aria-label="Enviar mensagem"
        title="Enviar mensagem (Enter)"
        disabled={!text.trim() || sending}
      >
        <SendHorizontal size={21} />
      </Button>
    </form>
  );
}
