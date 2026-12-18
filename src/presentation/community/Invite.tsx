import { useState } from "react";
import { Copy, Share2, Users } from "lucide-react";
import { Button } from "../button";

export function Invite({
  code,
  name,
  busy,
  generate,
}: {
  code?: string;
  name: string;
  busy: boolean;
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
    <section className="server-action invite-tools">
      <h3>
        <Users size={19} />
        Convidar pessoas
      </h3>
      <p>Cada convite vale por 24 horas e só pode ser usado uma vez.</p>
      {code && (
        <input
          readOnly
          aria-label="Convite gerado"
          value={value}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <div>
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
      {status && <p role="status">{status}</p>}
    </section>
  );
}
