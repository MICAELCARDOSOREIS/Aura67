import { useState, type RefObject } from "react";
import {
  Bell,
  Download,
  FileJson,
  FileText,
  LogOut,
  UserRound,
} from "lucide-react";
import { Button } from "./button";
import { SettingsDialog } from "./SettingsDialog";
import type { useCommunity } from "./useCommunity";

export function AccountSettings({
  dialog,
  vm,
  online,
  guest,
  logout,
  nickname,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  vm: ReturnType<typeof useCommunity>;
  online: boolean;
  guest: boolean;
  logout: () => void;
  nickname: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const value = draft ?? nickname;
  const next = value.trim();
  const display = next || nickname || "Você";
  const changed = next !== nickname && next.length > 0;
  const profile = (
    <form
      className="profile-settings"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && !vm.busy) vm.run("profile", next);
      }}
    >
      <div className="profile-preview">
        <div className="profile-cover" />
        <div className="profile-identity">
          <span aria-hidden="true" className="avatar">
            {Array.from(display)[0].toUpperCase()}
          </span>
          <div>
            <strong dir="auto">{display}</strong>
            <p>
              {online
                ? "Conta conectada"
                : guest
                  ? "Visitante neste dispositivo · Gmail não verificado"
                  : "Perfil local"}
            </p>
          </div>
        </div>
      </div>
      <div className="profile-label">
        <label htmlFor="community-profile">Seu apelido</label>
        <span>{value.length}/32</span>
      </div>
      <input
        id="community-profile"
        name="nickname"
        autoComplete="nickname"
        required
        maxLength={32}
        value={value}
        placeholder="Como quer ser chamado?"
        aria-describedby="profile-help"
        readOnly={vm.busy}
        onChange={(event) => {
          vm.clearNotice();
          setDraft(event.target.value);
        }}
      />
      <p id="profile-help">
        {online
          ? "Este nome aparece nas suas mensagens e na lista de membros."
          : "Seu apelido e suas conversas ficam neste navegador."}
      </p>
      <div className="settings-actions">
        {draft !== null && value !== nickname && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDraft(null);
              vm.clearNotice();
            }}
          >
            Desfazer
          </Button>
        )}
        <Button disabled={!changed || vm.busy}>Salvar alterações</Button>
      </div>
    </form>
  );
  const alerts = (
    <>
      <h3>Notificações neste dispositivo</h3>
      <p>
        {vm.pushState === "unconfigured"
          ? "As notificações ainda não foram configuradas neste servidor."
          : vm.pushState === "unsupported"
            ? "Este navegador não oferece suporte a notificações."
            : vm.pushState === "denied"
              ? "O navegador bloqueou as notificações. Altere a permissão nas configurações do site para ativá-las."
              : "Receba avisos de novas mensagens sem mostrar o conteúdo das conversas."}
      </p>
      {vm.pushAvailable && (
        <div className="settings-actions">
          <Button
            variant="ghost"
            disabled={vm.busy}
            onClick={() => vm.task("disable")}
          >
            Desativar
          </Button>
          {vm.pushState !== "denied" && (
            <Button disabled={vm.busy} onClick={() => vm.task("enable")}>
              Ativar notificações
            </Button>
          )}
        </div>
      )}
    </>
  );
  const backup = (
    <>
      <h3>Exportar conversas</h3>
      <p>
        Baixe até 100 mensagens recentes por canal. O arquivo pode incluir
        conversas privadas.
      </p>
      {(
        [
          {
            format: "markdown",
            label: "Markdown",
            hint: "Para ler e editar o histórico.",
            icon: FileText,
          },
          {
            format: "json",
            label: "JSON",
            hint: "Para guardar os dados estruturados.",
            icon: FileJson,
          },
        ] as const
      ).map(({ format, label, hint, icon: Icon }) => (
        <button
          type="button"
          key={format}
          className="export-option"
          aria-label={"Exportar " + label}
          disabled={vm.busy}
          onClick={() => vm.task(format)}
        >
          <Icon />
          <span>
            <strong>{label}</strong>
            <small>{hint}</small>
          </span>
          <Download size={19} />
        </button>
      ))}
    </>
  );
  return (
    <SettingsDialog
      dialog={dialog}
      title="Minha conta"
      notice={vm.notice}
      onDismiss={() => setDraft(null)}
      onReset={() => {
        vm.clearNotice();
        setConfirmExit(false);
      }}
      sections={[
        { label: "Seu perfil", icon: UserRound, content: profile },
        ...(online
          ? [{ label: "Notificações", icon: Bell, content: alerts }]
          : []),
        { label: "Dados e backup", icon: Download, content: backup },
      ]}
      footer={
        (online || guest) &&
        (confirmExit ? (
          <div className="exit-confirm">
            <p>
              {guest
                ? "Sair do modo visitante neste dispositivo?"
                : "Sair neste dispositivo? Os rascunhos serão apagados."}
            </p>
            <Button variant="ghost" onClick={() => setConfirmExit(false)}>
              Cancelar
            </Button>
            <Button className="exit-now" onClick={logout}>
              Sair
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmExit(true)}>
            <LogOut size={18} />
            {guest ? "Sair do modo visitante" : "Sair da conta"}
          </Button>
        ))
      }
    />
  );
}
