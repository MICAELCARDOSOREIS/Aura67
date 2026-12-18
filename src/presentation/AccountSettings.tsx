import { useState, type RefObject } from "react";
import {
  Bell,
  Download,
  ShieldCheck,
  FileJson,
  FileText,
  LogOut,
  UserRound,
} from "lucide-react";
import { Button } from "./button";
import { SettingsDialog } from "./SettingsDialog";
import {
  Avatar,
  Badge,
  Card,
  ConfirmDialog,
  Field,
  Input,
  Notice,
  SectionHeader,
  cx,
  focusRing,
} from "./ui";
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
  const [profileFeedback, setProfileFeedback] = useState<
    "idle" | "saved" | "error"
  >("idle");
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
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        saveProfile();
      }}
    >
      <div className="overflow-hidden rounded-3xl border border-line bg-sidebar shadow-[var(--shadow-pop)]">
        <div
          className="h-24 bg-[linear-gradient(120deg,#3b2f7a,#505bd5_55%,#1d7ea6)] bg-cover bg-[center_49%] max-[480px]:h-20"
          aria-hidden="true"
        />
        <div className="flex flex-wrap items-end gap-3 px-4 pb-4">
          <Avatar
            name={display}
            size="xl"
            status={online ? "Online" : "Offline"}
            decorative
            className="-mt-9 ring-[5px] ring-sidebar"
          />
          <div className="profile-identity min-w-0 flex-1 pb-1">
            <strong className="block truncate text-xl leading-7" dir="auto">
              {display}
            </strong>
            <p className="m-0 flex items-center gap-2 text-sm text-quiet">
              {online ? "Conta conectada" : "Perfil local"}
              <Badge tone={online ? "success" : "neutral"}>
                {online ? "Online" : "Local"}
              </Badge>
            </p>
          </div>
        </div>
      </div>
      <Field
        label="Seu apelido"
        counter={`${value.length}/32`}
        error={
          profileFeedback === "error"
            ? "Não foi possível salvar o apelido. Verifique a conexão e tente de novo."
            : undefined
        }
        hint={
          changed
            ? online
              ? "Este novo nome aparecerá nas suas mensagens e na lista de membros."
              : "Este novo apelido será usado no seu perfil local."
            : online
              ? "Este nome aparece nas suas mensagens e na lista de membros. Edite-o para habilitar o salvamento."
              : "Seu apelido e suas conversas ficam neste navegador. Edite-o para habilitar o salvamento."
        }
      >
        <Input
          id="community-profile"
          className="max-[640px]:min-h-12 max-[640px]:text-base"
          name="nickname"
          autoComplete="nickname"
          required
          maxLength={32}
          value={value}
          placeholder="Como quer ser chamado?"
          readOnly={vm.busy}
          onChange={(event) => {
            vm.clearNotice();
            setDraft(event.target.value);
            setProfileFeedback("idle");
          }}
        />
      </Field>
      {(profileSaving || profileFeedback === "saved") && (
        <Notice tone={profileFeedback === "saved" ? "success" : "info"}>
          {profileSaving
            ? "Salvando apelido…"
            : "Alteração salva. Apelido atualizado."}
        </Notice>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 max-[640px]:sticky max-[640px]:bottom-0 max-[640px]:z-10 max-[640px]:-mx-3 max-[640px]:border-t max-[640px]:border-line max-[640px]:bg-surface-raised max-[640px]:px-3 max-[640px]:py-2.5">
        {draft !== null && value !== nickname && (
          <Button
            type="button"
            variant="ghost"
            className="max-[640px]:min-h-12 max-[640px]:flex-1"
            onClick={() => {
              setDraft(null);
              setProfileFeedback("idle");
              vm.clearNotice();
            }}
          >
            Desfazer
          </Button>
        )}
        {profileFeedback === "error" && (
          <Button
            type="button"
            variant="ghost"
            className="text-[#ffc2b8] underline underline-offset-2 max-[640px]:min-h-12 max-[640px]:flex-1"
            disabled={profileSaving || vm.busy}
            onClick={saveProfile}
          >
            Tentar novamente
          </Button>
        )}
        <Button
          disabled={!changed || vm.busy || profileSaving}
          className="max-[640px]:min-h-12 max-[640px]:flex-1"
        >
          {profileSaving ? "Salvando…" : "Salvar apelido"}
        </Button>
      </div>
      <Card aria-label="Personalização">{personalization}</Card>
    </form>
  );
  const alerts = (
    <div className="grid gap-4">
      <SectionHeader
        icon={Bell}
        title="Notificações neste dispositivo"
        description={
          vm.pushState === "unconfigured"
            ? "As notificações ainda não foram configuradas neste servidor."
            : vm.pushState === "unsupported"
              ? "Este navegador não oferece suporte a notificações."
              : vm.pushState === "denied"
                ? "O navegador bloqueou as notificações. Altere a permissão nas configurações do site para ativá-las."
                : "Receba avisos de novas mensagens sem mostrar o conteúdo das conversas."
        }
      />
      {vm.pushAvailable && (
        <div className="settings-actions flex flex-wrap gap-2">
          <Button
            variant="ghost"
            className="border border-line max-[640px]:min-h-12 max-[640px]:flex-1"
            disabled={vm.busy}
            onClick={() => vm.task("disable")}
          >
            Desativar
          </Button>
          {vm.pushState !== "denied" && (
            <Button
              disabled={vm.busy}
              className="max-[640px]:min-h-12 max-[640px]:flex-1"
              onClick={() => vm.task("enable")}
            >
              Ativar notificações
            </Button>
          )}
        </div>
      )}
    </div>
  );
  const backup = (
    <div className="grid gap-3">
      <SectionHeader
        icon={Download}
        title="Exportar conversas"
        description="Baixe até 100 mensagens recentes por canal. O arquivo pode incluir conversas privadas."
      />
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
          className={cx(
            "export-option flex min-h-11 w-full items-center gap-3 rounded-2xl border border-line bg-sidebar p-4 text-left text-ink max-[640px]:min-h-16",
            "motion-safe:transition-colors hover:border-accent-soft/50 hover:bg-hover disabled:opacity-50",
            focusRing,
          )}
          aria-label={"Exportar " + label}
          disabled={vm.busy}
          onClick={() => vm.task(format)}
        >
          <span
            aria-hidden="true"
            className="grid size-11 flex-none place-items-center rounded-xl bg-accent/25 text-accent-soft"
          >
            <Icon size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block">{label}</strong>
            <small className="text-quiet">{hint}</small>
          </span>
          <Download
            size={19}
            aria-hidden="true"
            className="flex-none text-quiet"
          />
        </button>
      ))}
    </div>
  );
  return (
    <>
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
              <div className="grid gap-3">
                <SectionHeader
                  icon={ShieldCheck}
                  title="Privacidade e seus dados"
                  description="O que fica na sua conta e o que acontece nas chamadas."
                />
                {[
                  [
                    "Seus dados",
                    "Suas mensagens, perfil e comunidades ficam na sua conta. Você pode exportar suas conversas em Markdown ou JSON na seção Dados e backup, a qualquer momento.",
                  ],
                  [
                    "Chamadas",
                    "No modo direto, a chamada conecta os participantes entre si e pode revelar seu endereço IP a quem estiver na sala. Câmera e microfone começam desligados.",
                  ],
                  [
                    "Conta",
                    "Para sair neste dispositivo, use o botão Sair da conta abaixo. A exclusão definitiva da conta ainda não está disponível no app.",
                  ],
                ].map(([heading, text]) => (
                  <Card key={heading}>
                    <h3 className="m-0 mb-1 text-base font-bold text-ink">
                      {heading}
                    </h3>
                    <p className="m-0 text-sm leading-6 text-muted">{text}</p>
                  </Card>
                ))}
              </div>
            ),
          },
        ]}
        footer={
          online && (
            <Button
              variant="ghost"
              className="text-[#ffc2b8] hover:bg-[#3c2328] hover:text-[#ffd9d2] max-[640px]:min-h-12 max-[640px]:w-full"
              onClick={() => setConfirmExit(true)}
            >
              <LogOut size={18} aria-hidden="true" />
              Sair da conta
            </Button>
          )
        }
      />
      <ConfirmDialog
        open={confirmExit}
        title="Sair neste dispositivo?"
        description="Os rascunhos serão apagados. Suas mensagens e comunidades continuam na sua conta."
        confirmLabel="Sair"
        onClose={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          logout();
        }}
      />
    </>
  );
}
