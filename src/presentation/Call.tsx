import { useEffect, useRef, useState } from "react";
import { Video } from "lucide-react";
import { Button } from "./button";
import { join } from "../infra/call";
function useCall(room: string) {
  const dialog = useRef<HTMLDialogElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [notice, tell] = useState("");
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    tell("Conectando…");
    join(room, controller.signal)
      .then((ui) => {
        if (!controller.signal.aborted) {
          mount.current?.replaceChildren(ui);
          tell("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          tell("Chamada indisponível. Verifique se o canal está configurado.");
      });
    return () => controller.abort();
  }, [active, room]);
  return {
    dialog,
    mount,
    notice,
    open: () => {
      dialog.current?.showModal();
      setActive(true);
    },
    close: () => setActive(false),
  };
}
export function Call({ room }: { room: string }) {
  const vm = useCall(room);
  if (process.env.NEXT_PUBLIC_CALLS !== "true" || room.length !== 36)
    return null;
  return (
    <>
      <Button variant="ghost" onClick={vm.open}>
        <Video size={16} />
        Chamada
      </Button>
      <dialog
        className="call-dialog"
        aria-labelledby="call-dialog-title"
        ref={vm.dialog}
        onClose={vm.close}
      >
        <div className="call-dialog-head">
          <div>
            <p className="eyebrow">Conversa ao vivo</p>
            <h2 id="call-dialog-title">Chamada</h2>
          </div>
          <Button variant="ghost" onClick={() => vm.dialog.current?.close()}>
            Sair da chamada
          </Button>
        </div>
        <p className="call-notice" role="status">
          {vm.notice}
        </p>
        <div ref={vm.mount} className="call-stage" />
      </dialog>
    </>
  );
}
