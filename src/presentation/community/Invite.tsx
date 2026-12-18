import { useState } from "react";
import { Copy, Share2, Users } from "lucide-react";
import { Button } from "../button";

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
    <section className="server-action min-w-0 p-3.5">
      <h3 className="mb-2 mt-0 flex items-center gap-2.5 text-base font-semibold">
        <Users className="text-[#b8beff]" size={19} />
        Convidar pessoas
      </h3>
      <p className="m-0 text-sm leading-5 text-muted">
        {maxUses == null && expiresInHours == null
          ? "Sem limite de usos e sem expiração."
          : `${maxUses == null ? "Sem limite de usos" : `Até ${maxUses} usos`}${expiresInHours == null ? " e sem expiração." : ` · expira em ${expiresInHours} h.`}`}
      </p>
      {code && (
        <input
          className="mt-3 min-h-11 w-full rounded-[9px] border border-[#828592] bg-canvas px-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c1c7ff]"
          readOnly
          aria-label="Convite gerado"
          value={value}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {code && (
          <Button onClick={copy}>
            <Copy size={16} />
            {web ? "Copiar link" : "Copiar código"}
          </Button>
        )}
        {code && typeof navigator.share === "function" && (
          <Button variant="ghost" onClick={share}>
            <Share2 size={16} />
            Compartilhar
          </Button>
        )}
        <Button
          disabled={busy}
          variant={code ? "ghost" : "default"}
          onClick={generate}
        >
          {code ? "Novo convite" : "Gerar convite"}
        </Button>
      </div>
      {status && (
        <p className="mb-0 mt-2 text-sm text-[#a4e5cd]" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
