import { Server } from "lucide-react";
import { roleLabel } from "../../domain/roles";
import { Button } from "../button";
import type { useCommunity } from "../useCommunity";
import { Avatar, Badge, Card, Field, Input, SectionHeader } from "../ui";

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
      <Card className="server-action grid min-w-0 gap-3">
        <SectionHeader
          icon={Server}
          title="Nenhum servidor selecionado"
          description="Crie uma comunidade ou entre usando um convite."
        />
        <Button
          className="max-[640px]:min-h-12 max-[640px]:w-full"
          onClick={openServerDialog}
        >
          Adicionar servidor
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <Card className="active-server grid min-w-0 gap-4">
        <header className="flex min-w-0 flex-wrap items-center gap-3">
          <Avatar
            name={space.name}
            size="lg"
            decorative
            className="rounded-2xl"
          />
          <div className="min-w-0 flex-1">
            <p className="m-0 text-xs font-bold uppercase tracking-wide text-accent-soft">
              Comunidade
            </p>
            <h3
              className="m-0 mt-0.5 break-words text-base font-bold"
              dir="auto"
            >
              {space.name}
            </h3>
          </div>
          <Badge tone="accent">
            {vm.members.length} {vm.members.length === 1 ? "membro" : "membros"}
          </Badge>
        </header>
        {vm.canRenameSpace ? (
          <form
            className="grid gap-2.5"
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(
                new FormData(event.currentTarget).get("name") ?? "",
              );
              vm.run("rename", name, space.id);
            }}
          >
            <Field label="Nome da comunidade">
              <Input
                className="max-[640px]:min-h-12 max-[640px]:text-base"
                key={space.id + space.name}
                id="community-rename"
                name="name"
                defaultValue={space.name}
                maxLength={48}
                required
              />
            </Field>
            <Button
              disabled={vm.busy}
              className="max-[640px]:min-h-12 max-[640px]:w-full sm:justify-self-start"
            >
              Salvar nome
            </Button>
          </form>
        ) : (
          <p className="m-0 text-sm text-muted">
            Você participa desta comunidade como{" "}
            {vm.myRole ? roleLabel(vm.myRole).toLowerCase() : "membro"}.
          </p>
        )}
      </Card>
      <Card className="grid min-w-0 gap-2" aria-label="Resumo da comunidade">
        <SectionHeader icon={Server} title="Resumo" />
        <p className="m-0 text-sm text-muted">
          {vm.channels.length} {vm.channels.length === 1 ? "canal" : "canais"}{" "}
          disponíveis.
        </p>
      </Card>
    </div>
  );
}
