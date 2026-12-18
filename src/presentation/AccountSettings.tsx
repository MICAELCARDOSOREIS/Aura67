import { useState, type RefObject } from "react";
import {
  Bell,
  Check,
  Download,
  ShieldCheck,
  FileJson,
  FileText,
  LogOut,
  UserRound,
} from "lucide-react";
import { Button } from "./button";
import { SettingsDialog } from "./SettingsDialog";
import type { useCommunity } from "./useCommunity";

export function AccountSettings({
  personalization,
  dialog,
  vm,
  online,
  logout,
  nickname,
}: {
  personalization: React.ReactNode;
  dialog: RefObject<HTMLDialogElement | null>;
  vm: ReturnType<typeof useCommunity>;
  online: boolean;
  logout: () => void;
  nickname: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<"idle" | "saved" | "error">("idle");
  const value = draft ?? nickname;
  const next = value.trim();
  const display = next || nickname || "Você";
  const changed = next !== nickname && next.length > 0;
  function saveProfile() {
    if (!changed || vm.busy || profileSaving) return;
    setProfileSaving(true);
    setProfileFeedback("idle");
    vm.run("profile", next, undefined, {
      onSuccess: () => {
        setProfileSaving(false);
        setProfileFeedback("saved");
      },
      onError: () => {
        setProfileSaving(false);
        setProfileFeedback("error");
      },
    });
  }
  const profile = (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        saveProfile();
      }}
    >
      <div className="mb-2 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="h-20 bg-[url('/serra.svg')] bg-cover bg-[center_49%]" aria-hidden="true" />
        <div className="flex items-end gap-3 px-4 pb-3">
          <span aria-hidden="true" className="avatar -mt-7 grid size-[68px] flex-none place-items-center rounded-full border-[5px] border-surface bg-[#6553cc] text-2xl font-bold text-white">
            {Array.from(display)[0].toUpperCase()}
          </span>
          <div className="profile-identity min-w-0 pb-1">
            <strong className="block truncate text-lg leading-6" dir="auto">{display}</strong>
            <p className="m-0 text-sm text-muted">{online ? "Conta conectada" : "Perfil local"}</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm font-semibold">
        <label htmlFor="community-profile">Seu apelido</label>
        <span className="font-normal tabular-nums text-muted">{value.length}/32</span>
      </div>
      <input
        className="block min-h-11 w-full rounded-lg border border-[#777b89] bg-canvas px-3 py-2 text-ink outline-none transition-colors focus-visible:border-[#aeb6ff] focus-visible:ring-2 focus-visible:ring-[#aeb6ff]/30 motion-reduce:transition-none"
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
          setProfileFeedback("idle");
        }}
      />
      <p className="m-0 text-sm leading-5 text-muted" id="profile-help">
        {changed
          ? online
            ? "Este novo nome aparecerá nas suas mensagens e na lista de membros."
            : "Este novo apelido será usado no seu perfil local."
          : online
            ? "Este nome aparece nas suas mensagens e na lista de membros. Edite-o para habilitar o salvamento."
            : "Seu apelido e suas conversas ficam neste navegador. Edite-o para habilitar o salvamento."}
      </p>
      {profileSaving || profileFeedback !== "idle" ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm ${
            profileFeedback === "error"
              ? "border-[#a94752] bg-[#3c2328] text-[#ffc2b8]"
              : profileFeedback === "saved"
                ? "border-[#367a5b] bg-[#1d3329] text-[#a4e5cd]"
                : "border-line bg-surface-raised text-muted"
          }`}
          role={profileFeedback === "error" ? "alert" : "status"}
          aria-live={profileFeedback === "error" ? "assertive" : "polite"}
        >
          <span className="flex min-w-0 items-center gap-2">
            {profileFeedback === "saved" && <Check size={16} aria-hidden="true" />}
            {profileSaving
              ? "Salvando apelido…"
              : profileFeedback === "saved"
                ? "Apelido salvo."
                : "Não foi possível salvar o apelido."}
          </span>
          {profileFeedback === "error" && (
            <Button
              type="button"
              variant="ghost"
              className="min-h-8 px-2 text-[#ffc2b8] underline underline-offset-2"
              disabled={profileSaving || vm.busy}
              onClick={saveProfile}
            >
              Tentar novamente
            </Button>
          )}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {draft !== null && value !== nickname && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDraft(null);
              setProfileFeedback("idle");
              vm.clearNotice();
            }}
          >
            Desfazer
          </Button>
        )}
        <Button disabled={!changed || vm.busy || profileSaving}>
          {profileSaving ? "Salvando…" : "Salvar apelido"}
        </Button>
      </div>
      <div className="mt-1 rounded-2xl border border-line bg-surface p-3">
        {personalization}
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
          className="export-option mt-3 flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface p-3.5 text-left text-ink hover:bg-surface-hover"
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
        setProfileFeedback("idle");
      }}
      sections={[
        { label: "Seu perfil", icon: UserRound, content: profile },
        ...(online
          ? [{ label: "Notificações", icon: Bell, content: alerts }]
          : []),
        { label: "Dados e backup", icon: Download, content: backup },
        {
          label: "Privacidade",
          icon: ShieldCheck,
          content: (
            <div className="grid gap-3 text-sm leading-6 text-muted">
              <section className="rounded-xl border border-line bg-surface p-4">
                <h3 className="mb-1 text-base font-semibold text-ink">Seus dados</h3>
                <p className="m-0">Suas mensagens, perfil e comunidades ficam na sua conta. Você pode exportar suas conversas em Markdown ou JSON na seção Dados e backup, a qualquer momento.</p>
              </section>
              <section className="rounded-xl border border-line bg-surface p-4">
                <h3 className="mb-1 text-base font-semibold text-ink">Chamadas</h3>
                <p className="m-0">No modo direto, a chamada conecta os participantes entre si e pode revelar seu endereço IP a quem estiver na sala. Câmera e microfone começam desligados.</p>
              </section>
              <section className="rounded-xl border border-line bg-surface p-4">
                <h3 className="mb-1 text-base font-semibold text-ink">Conta</h3>
                <p className="m-0">Para sair neste dispositivo, use o botão Sair da conta abaixo. A exclusão definitiva da conta ainda não está disponível no app.</p>
              </section>
            </div>
          ),
        },
      ]}
      footer={
        online &&
        (confirmExit ? (
          <div className="exit-confirm">
            <p>Sair neste dispositivo? Os rascunhos serão apagados.</p>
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
            Sair da conta
          </Button>
        ))
      }
    />
  );
}
