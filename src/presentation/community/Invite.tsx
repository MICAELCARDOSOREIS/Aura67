import { useState } from "react";
import { Copy, Link2, Share2, Users } from "lucide-react";
import { Button } from "../button";
import { Card, Field, Input, Notice, SectionHeader } from "../ui";

export function Invite({
  code,
  name,
  busy,
  maxUses,
  expiresInHours,
  generate,
}: {
  code?: string;
  name: string;
  busy: boolean;
  maxUses?: number | null;
  expiresInHours?: number | null;
  generate: () => void;
}) {
  const [status, setStatus] = useState("");
  const web =
    ["http:", "https:"].includes(location.protocol) &&
    !("__TAURI_INTERNALS__" in window) &&
    location.hostname !== "tauri.localhost";
  const value = web ? location.origin + "/#convite=" + code : (code ?? "");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(web ? "Link copiado." : "Código copiado.");
    } catch {
      setStatus("Selecione o convite acima e copie manualmente.");
    }
  }
  async function share() {
    try {
      await navigator.share({
        title: name,
        text:
          "Entre no servidor " +
          name +
          " no aura67" +
          (web ? "" : " com o código " + code),
        ...(web ? { url: value } : {}),
      });
    } catch (error) {
      if ((error as Error).name !== "AbortError") await copy();
    }
  }
  return (
    <Card className="server-action grid content-start gap-3">
      <SectionHeader
        icon={Users}
        title="Convidar pessoas"
        description={
          maxUses == null && expiresInHours == null
            ? "Sem limite de usos e sem expiração."
            : `${maxUses == null ? "Sem limite de usos" : `Até ${maxUses} usos`}${expiresInHours == null ? " e sem expiração." : ` · expira em ${expiresInHours} h.`}`
        }
      />
      {code ? (
        <Field label={web ? "Link do convite" : "Código do convite"} hideLabel>
          <Input
            className="font-mono text-[13px] max-[640px]:min-h-12 max-[640px]:text-sm"
            readOnly
            aria-label="Convite gerado"
            value={value}
            onFocus={(e) => e.currentTarget.select()}
          />
        </Field>
      ) : (
        <p className="m-0 flex items-center gap-2 rounded-xl border border-dashed border-line bg-input px-3 py-2.5 text-sm text-quiet">
          <Link2
            size={16}
            aria-hidden="true"
            className="flex-none text-accent-soft"
          />
          Nenhum convite ativo. Gere um para compartilhar.
        </p>
      )}
      <div className="flex flex-wrap gap-2 max-[640px]:grid max-[640px]:grid-cols-2">
        {code && (
          <Button
            data-invite-action
            className="max-[640px]:min-h-12"
            onClick={copy}
          >
            <Copy size={16} aria-hidden="true" />
            {web ? "Copiar link" : "Copiar código"}
          </Button>
        )}
        {code && typeof navigator.share === "function" && (
          <Button
            variant="outline"
            className="max-[640px]:min-h-12"
            onClick={share}
          >
            <Share2 size={16} aria-hidden="true" />
            Compartilhar
          </Button>
        )}
        <Button
          data-invite-action
          disabled={busy}
          variant={code ? "ghost" : "default"}
          className={
            code
              ? "border border-line max-[640px]:col-span-2 max-[640px]:min-h-12"
              : "max-[640px]:col-span-2 max-[640px]:min-h-12"
          }
          onClick={generate}
        >
          {code ? "Novo convite" : "Gerar convite"}
        </Button>
      </div>
      {status && (
        <Notice tone={status.includes("manualmente") ? "warning" : "success"}>
          {status}
        </Notice>
      )}
    </Card>
  );
}
