import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowLeft, ChevronRight, Link2, Plus, X } from "lucide-react";
import { Button } from "../button";
import type { useCommunity } from "../useCommunity";
import { SheetHandle, sheetClass, useSheetDrag } from "./sheet";
import { cx } from "../ui";

type Intent = "choose" | "create" | "join";

export function ServerDialog({
  dialog,
  online,
  vm,
  joinValue,
  setJoinValue,
  intent,
  setIntent,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  online: boolean;
  vm: ReturnType<typeof useCommunity>;
  joinValue: string;
  setJoinValue: (value: string) => void;
  intent: Intent;
  setIntent: (value: Intent) => void;
}) {
  const drag = useSheetDrag(() => dialog.current?.close());
  const createInput = useRef<HTMLInputElement>(null);
  const joinInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) return;
    if (intent === "create") createInput.current?.focus();
    if (intent === "join") joinInput.current?.focus();
  }, [intent, dialog]);
  return (
    <dialog
      ref={dialog}
      data-sheet
      className={cx(
        "community-dialog fixed inset-0 m-auto max-h-[min(82dvh,560px)] w-[min(560px,calc(100vw-28px))] flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised p-0 text-ink shadow-2xl open:flex",
        sheetClass,
      )}
      aria-labelledby="server-intent-title"
      aria-describedby={vm.notice ? "server-dialog-notice" : undefined}
      onClose={() => {
        if (dialog.current) dialog.current.style.transform = "";
        setIntent("choose");
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <SheetHandle drag={drag} />
      <header className="flex flex-none items-start justify-between gap-3 border-b border-line p-5 max-[640px]:px-4 max-[640px]:pb-4 max-[640px]:pt-1">
        <div>
          <h2 className="m-0" id="server-intent-title">
            {intent === "choose"
              ? "Adicionar servidor"
              : intent === "create"
                ? "Criar comunidade"
                : "Entrar com código"}
          </h2>
          <p className="mb-0 mt-1 text-sm text-muted">
            {intent === "choose"
              ? "Escolha o que você quer fazer."
              : intent === "create"
                ? "Dê um nome para sua comunidade."
                : "Cole o convite que alguém compartilhou com você."}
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
      <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain p-5 max-[640px]:px-4 max-[640px]:pb-[max(20px,env(safe-area-inset-bottom))]">
        {intent === "choose" && (
          <div className="server-intent-grid">
            <button
              type="button"
              className="server-intent-option"
              onClick={() => setIntent("create")}
            >
              <span className="server-intent-icon" aria-hidden="true">
                <Plus size={21} />
              </span>
              <span className="server-intent-copy">
                <strong>Criar comunidade</strong>
                <small>Comece um espaço novo para suas conversas.</small>
              </span>
              <ChevronRight
                className="server-intent-arrow"
                size={19}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="server-intent-option"
              disabled={!online}
              onClick={() => setIntent("join")}
            >
              <span className="server-intent-icon" aria-hidden="true">
                <Link2 size={20} />
              </span>
              <span className="server-intent-copy">
                <strong>Entrar com código</strong>
                <small>
                  {online
                    ? "Use um link ou código de convite."
                    : "Entre em uma conta para usar um convite."}
                </small>
              </span>
              <ChevronRight
                className="server-intent-arrow"
                size={19}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
        {intent === "create" && (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(
                new FormData(event.currentTarget).get("name") ?? "",
              );
              vm.run("create", name, undefined, {
                onSuccess: () => dialog.current?.close(),
              });
            }}
          >
            <label
              className="grid gap-1 text-sm font-semibold"
              htmlFor="server-create-name"
            >
              Nome da comunidade
            </label>
            <input
              ref={createInput}
              id="server-create-name"
              name="name"
              className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
              placeholder="Ex.: Clube de leitura"
              maxLength={48}
              autoComplete="off"
              aria-describedby={vm.notice ? "server-dialog-notice" : undefined}
              required
            />
            <div className="flex justify-end gap-2 max-[640px]:grid max-[640px]:grid-cols-[auto_minmax(0,1fr)]">
              <Button
                type="button"
                variant="ghost"
                className="max-[640px]:min-h-12"
                onClick={() => setIntent("choose")}
              >
                <ArrowLeft size={16} />
                Voltar
              </Button>
              <Button disabled={vm.busy} className="max-[640px]:min-h-12">
                Criar comunidade
              </Button>
            </div>
          </form>
        )}
        {intent === "join" && (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              vm.join(joinValue, () => {
                setJoinValue("");
                dialog.current?.close();
              });
            }}
          >
            <label
              className="grid gap-1 text-sm font-semibold"
              htmlFor="community-join"
            >
              Link ou código de convite
            </label>
            <input
              ref={joinInput}
              id="community-join"
              className="min-h-11 w-full min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink max-[640px]:min-h-12 max-[640px]:text-base"
              value={joinValue}
              onChange={(event) => setJoinValue(event.target.value)}
              placeholder="Cole o link ou código"
              maxLength={512}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-describedby={vm.notice ? "server-dialog-notice" : undefined}
              required
            />
            <div className="flex justify-end gap-2 max-[640px]:grid max-[640px]:grid-cols-[auto_minmax(0,1fr)]">
              <Button
                type="button"
                variant="ghost"
                className="max-[640px]:min-h-12"
                onClick={() => setIntent("choose")}
              >
                <ArrowLeft size={16} />
                Voltar
              </Button>
              <Button disabled={vm.busy} className="max-[640px]:min-h-12">
                Entrar na comunidade
              </Button>
            </div>
          </form>
        )}
        {vm.notice && (
          <p
            id="server-dialog-notice"
            className="m-0 text-sm text-muted"
            role="status"
          >
            {vm.notice}
          </p>
        )}
      </div>
    </dialog>
  );
}
