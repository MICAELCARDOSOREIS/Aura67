import { Server } from "lucide-react";
import { roleLabel } from "../../domain/roles";
import { Button } from "../button";
import type { useCommunity } from "../useCommunity";

export function ServersPanel({
  vm,
  openServerDialog,
}: {
  vm: ReturnType<typeof useCommunity>;
  openServerDialog: () => void;
}) {
  const space = vm.space;
  if (!space) {
    return (
      <section
        className="server-action min-w-0"
        aria-labelledby="servers-empty-title"
      >
        <h3 id="servers-empty-title">
          <Server className="text-[#b8beff]" size={19} />
          Nenhum servidor selecionado
        </h3>
        <p className="m-0 mb-3 text-sm leading-5 text-muted">
          Crie uma comunidade ou entre usando um convite.
        </p>
        <Button onClick={openServerDialog}>Adicionar servidor</Button>
      </section>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <section className="active-server rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-center gap-3">
          <span
            className="grid size-11 flex-none place-items-center rounded-xl border border-[#555a86] bg-[#363955] text-[#c3c8ff]"
            aria-hidden="true"
          >
            <Server size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="m-0 text-xs font-bold uppercase tracking-wide text-[#c1c7ff]">
              Comunidade
            </p>
            <h3 className="m-0 mt-0.5 truncate text-base font-bold">
              {space.name}
            </h3>
          </div>
          <span className="rounded-full border border-line bg-surface-raised px-2.5 py-1 text-xs font-semibold text-muted">
            {vm.members.length} {vm.members.length === 1 ? "membro" : "membros"}
          </span>
        </div>
        {vm.canRenameSpace ? (
          <form
            className="mt-5 grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(
                new FormData(event.currentTarget).get("name") ?? "",
              );
              vm.run("rename", name, space.id);
            }}
          >
            <label className="text-sm font-semibold" htmlFor="community-rename">
              Nome da comunidade
            </label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[520px]:grid-cols-1">
              <input
                key={space.id + space.name}
                id="community-rename"
                name="name"
                defaultValue={space.name}
                maxLength={48}
                required
                className="min-h-11 min-w-0 rounded-lg border border-line bg-canvas px-3 text-ink"
              />
              <Button disabled={vm.busy}>Salvar nome</Button>
            </div>
          </form>
        ) : (
          <p className="mb-0 mt-4 text-sm text-muted">
            Você participa desta comunidade como{" "}
            {vm.myRole ? roleLabel(vm.myRole).toLowerCase() : "membro"}.
          </p>
        )}
      </section>
      <section
        className="grid gap-2 rounded-2xl border border-line bg-surface p-4"
        aria-label="Resumo da comunidade"
      >
        <h3 className="m-0 text-base font-semibold">Resumo</h3>
        <p className="m-0 text-sm text-muted">
          {vm.channels.length} {vm.channels.length === 1 ? "canal" : "canais"}{" "}
          disponíveis.
        </p>
      </section>
    </div>
  );
}
