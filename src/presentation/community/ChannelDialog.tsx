import { useRef, useState, type RefObject } from "react";
import { MessagesSquare, Volume2, X } from "lucide-react";
import { Button } from "../button";
import type { ChannelKind } from "../../domain/community";
import type { useCommunity } from "../useCommunity";
import { SheetHandle, sheetClass, useSheetDrag } from "./sheet";
import { cx } from "../ui";

export function ChannelDialog({
  dialog,
  vm,
  spaceId,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  vm: ReturnType<typeof useCommunity>;
  spaceId?: string;
}) {
  const [kind, setKind] = useState<ChannelKind>("text");
  const name = useRef<HTMLInputElement>(null);
  const drag = useSheetDrag(() => dialog.current?.close());
  return (
    <dialog
      ref={dialog}
      data-sheet
      className={cx(
        "community-dialog fixed inset-0 m-auto max-h-[min(82dvh,560px)] w-[min(520px,calc(100vw-28px))] flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised p-0 text-ink shadow-2xl open:flex",
        sheetClass,
      )}
      aria-labelledby="new-channel-title"
      aria-describedby={vm.notice ? "channel-dialog-notice" : undefined}
      onClose={() => {
        if (dialog.current) dialog.current.style.transform = "";
        setKind("text");
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <SheetHandle drag={drag} />
      <header className="flex flex-none items-start justify-between gap-3 border-b border-line p-5 max-[640px]:px-4 max-[640px]:pb-4 max-[640px]:pt-1">
        <div>
          <h2 className="m-0" id="new-channel-title">
            Novo canal
          </h2>
          <p className="mb-0 mt-1 text-sm text-muted">
            Escolha onde essa conversa vai acontecer.
          </p>
        </div>
        <Button
          variant="ghost"
          className="flex-none max-[640px]:min-h-12 max-[640px]:min-w-12"
          aria-label="Fechar"
          title="Fechar (Esc)"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </Button>
      </header>
      <form
        className="channel-create-form grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain p-5 max-[640px]:px-4 max-[640px]:pb-[max(20px,env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          vm.run(
            "channel",
            String(form.get("name") ?? ""),
            spaceId,
            {
              onSuccess: () => dialog.current?.close(),
            },
            {
              channelKind: kind,
              topic: String(form.get("topic") ?? ""),
            },
          );
        }}
      >
        <div className="channel-form-field">
          <label className="text-sm font-semibold" htmlFor="community-channel">
            Nome do canal
          </label>
          <input
            ref={name}
            autoFocus
            id="community-channel"
            name="name"
            className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
            placeholder="Ex.: geral"
            autoComplete="off"
            aria-describedby={vm.notice ? "channel-dialog-notice" : undefined}
            maxLength={32}
            required
          />
        </div>
        <fieldset className="channel-kind-picker grid gap-2 border-0 p-0">
          <legend className="text-sm font-semibold">Tipo</legend>
          <div className="channel-kind-options">
            <label className="channel-kind-option">
              <input
                type="radio"
                name="channel-kind"
                checked={kind === "text"}
                onChange={() => setKind("text")}
              />
              <MessagesSquare size={17} aria-hidden="true" />
              <span>Texto</span>
            </label>
            <label className="channel-kind-option">
              <input
                type="radio"
                name="channel-kind"
                checked={kind === "voice"}
                onChange={() => setKind("voice")}
              />
              <Volume2 size={17} aria-hidden="true" />
              <span>Voz</span>
            </label>
          </div>
        </fieldset>
        <div className="channel-form-field">
          <label
            className="flex flex-wrap items-baseline gap-1 text-sm font-semibold"
            htmlFor="community-channel-topic"
          >
            Tópico <span className="font-normal text-muted">opcional</span>
          </label>
          <input
            id="community-channel-topic"
            name="topic"
            className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
            placeholder="Sobre o que é este canal?"
            maxLength={120}
          />
        </div>
        {vm.notice && (
          <p
            id="channel-dialog-notice"
            className="m-0 text-sm text-muted"
            role="status"
          >
            {vm.notice}
          </p>
        )}
        <div className="flex justify-end">
          <Button
            disabled={vm.busy || !spaceId}
            className="max-[640px]:min-h-12 max-[640px]:w-full"
          >
            Criar canal
          </Button>
        </div>
      </form>
    </dialog>
  );
}
