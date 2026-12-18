import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Bell, UserRound } from "lucide-react";
import { AccountSettings } from "./AccountSettings";
import { ChannelFinder } from "./ChannelFinder";
import { MusicQueue } from "./Music";
import { SettingsDialog } from "./SettingsDialog";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { Profile } from "./Social";
import { ChannelDialog } from "./community/ChannelDialog";
import { FriendsPanel } from "./community/FriendsPanel";
import { Invite } from "./community/Invite";
import { DangerPanel } from "./community/ManagementPanels";
import { ServerDialog } from "./community/ServerDialog";
import type { useCommunity } from "./useCommunity";

/**
 * Contrato móvel (360–430px) das telas de música, social, servidores,
 * conta e busca: folha inferior de largura total, alvos de 48px,
 * rolagem interna e textos claros em português. Sem jsdom no projeto:
 * renderizamos para HTML estático e afirmamos classes e textos que o
 * navegador expõe (mesmo padrão de ui.test.tsx).
 */
const html = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>);
const dialogRef = () => ({ current: null });
const SHEET = "max-[640px]:bottom-0";
const FULL_WIDTH = "max-[640px]:w-full";
const TARGET = "max-[640px]:min-h-12";

describe("folha inferior no celular", () => {
  it("configurações: folha, abas grandes e rodapé fixo", () => {
    const out = html(
      <SettingsDialog
        dialog={dialogRef()}
        title="Minha conta"
        notice=""
        onReset={() => {}}
        sections={[
          { label: "Seu perfil", icon: UserRound, content: <p>Perfil</p> },
          { label: "Notificações", icon: Bell, content: <p>Avisos</p> },
        ]}
        footer={<button type="button">Sair da conta</button>}
      />,
    );
    expect(out).toContain(SHEET);
    expect(out).toContain(FULL_WIDTH);
    expect(out).toContain("data-sheet");
    expect(out).toContain("sheet-handle");
    expect(out).toContain(TARGET); // abas e fechar
    expect(out).toContain("settings-footer-bar");
    expect(out).toContain("env(safe-area-inset-bottom)");
    expect(out).toContain('role="tablist"');
  });

  it("servidor e canal: folha com rolagem interna", () => {
    const vm = {
      notice: "",
      busy: false,
      run: vi.fn(),
    } as unknown as ReturnType<typeof useCommunity>;
    const server = html(
      <ServerDialog
        dialog={dialogRef()}
        online
        vm={vm}
        joinValue=""
        setJoinValue={() => {}}
        intent="choose"
        setIntent={() => {}}
      />,
    );
    expect(server).toContain(SHEET);
    expect(server).toContain("Criar comunidade");
    expect(server).toContain("Entrar com código");
    expect(server).toContain("overflow-y-auto");

    const channel = html(
      <ChannelDialog dialog={dialogRef()} vm={vm} spaceId="s1" />,
    );
    expect(channel).toContain(SHEET);
    expect(channel).toContain("Novo canal");
    expect(channel).toContain(TARGET);
  });

  it("atalhos: folha e fechar grande", () => {
    const out = html(<ShortcutsDialog />);
    expect(out).toContain(SHEET);
    expect(out).toContain("Atalhos de teclado");
    expect(out).toContain("max-[640px]:min-w-12");
  });
});

describe("busca de canais no toque", () => {
  it("botão visível sem dica de teclado e paleta em folha", () => {
    const out = html(
      <ChannelFinder
        channels={[
          { id: "geral", name: "geral" },
          { id: "avisos", name: "avisos" },
        ]}
        direct={false}
        select={() => {}}
      />,
    );
    // O acionador não some mais no celular; só a dica "Ctrl K" some.
    expect(out).toContain("find-channel");
    expect(out).not.toContain(
      "find-channel mx-2.5 mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-line bg-input px-3 text-sm text-quiet motion-safe:transition-colors hover:border-accent-soft/50 hover:text-ink max-[800px]:hidden",
    );
    expect(out).toContain("max-[800px]:min-h-12");
    expect(out).toContain(SHEET);
    expect(out).toContain("geral");
    expect(out).toContain("2 resultados");
    expect(out).toContain('aria-label="Fechar busca"');
  });
});

describe("conta e social", () => {
  it("conta: salvar alcançável, sair no rodapé e campo grande", () => {
    const vm = {
      notice: "",
      busy: false,
      pushState: "granted",
      pushAvailable: true,
      clearNotice: () => {},
      run: vi.fn(),
      task: vi.fn(),
    } as unknown as ReturnType<typeof useCommunity>;
    const out = html(
      <AccountSettings
        personalization={<p>Foto e status</p>}
        dialog={dialogRef()}
        vm={vm}
        online
        logout={() => {}}
        nickname="Ana"
      />,
    );
    expect(out).toContain("Salvar apelido");
    expect(out).toContain("Sair da conta");
    expect(out).toContain("max-[640px]:sticky");
    expect(out).toContain(TARGET);
    expect(out).toContain("Exportar conversas");
  });

  it("perfil: foto e status com alvos grandes", () => {
    const out = html(
      <Profile
        user="u1"
        name="Ana"
        profiles={[]}
        refresh={() => {}}
        settings
      />,
    );
    expect(out).toContain("Alterar foto");
    expect(out).toContain("Seu status");
    expect(out).toContain(TARGET);
  });

  it("amigos: formulários e ações grandes, sem texto de depuração", () => {
    const vm = {
      busy: false,
      incoming: [],
      clearNotice: () => {},
      requestFriend: vi.fn(),
      run: vi.fn(),
      name: (id: string) => id,
      pick: () => {},
      select: () => {},
      query: { data: { contacts: [] } },
      searchFriends: {
        value: "",
        set: () => {},
        loading: false,
        error: false,
        ready: false,
        people: [],
      },
    } as unknown as ReturnType<typeof useCommunity>;
    const out = html(
      <FriendsPanel
        vm={vm}
        user="u1"
        nickname="Ana"
        sent={[]}
        friends={[]}
        copyNotice=""
        setCopyNotice={() => {}}
        friendId=""
        setFriendId={() => {}}
        closeDialog={() => {}}
      />,
    );
    expect(out).toContain("Enviar pedido");
    expect(out).toContain("Copiar ID");
    expect(out).toContain(TARGET);
    expect(out).toContain("Sua lista de amigos começa aqui");
  });

  it("convite: copiar e compartilhar grandes", () => {
    vi.stubGlobal("location", {
      protocol: "https:",
      hostname: "aura67.exemplo",
      origin: "https://aura67.exemplo",
    });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", {});
    try {
      const out = html(
        <Invite code="abc123" name="Clube" busy={false} generate={() => {}} />,
      );
      expect(out).toContain("Copiar link");
      expect(out).toContain("Novo convite");
      expect(out).toContain(TARGET);
      expect(out).toContain("https://aura67.exemplo/#convite=abc123");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("zona de perigo usa confirmação do app, não a do navegador", () => {
    const vm = {
      space: { id: "s1", name: "Clube" },
      canLeaveSpace: true,
      canDeleteSpace: true,
      busy: false,
      run: vi.fn(),
    } as unknown as ReturnType<typeof useCommunity>;
    const out = html(<DangerPanel vm={vm} onComplete={() => {}} />);
    expect(out).toContain("Sair da comunidade");
    expect(out).toContain("Excluir comunidade");
    expect(out).toContain(TARGET);
  });
});

describe("música", () => {
  it("fila em folha com alça, fechar grande e textos claros", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const out = html(
      <QueryClientProvider client={client}>
        <MusicQueue room="geral" user="local" open onClose={() => {}} />
      </QueryClientProvider>,
    );
    expect(out).toContain("Fila de música");
    expect(out).toContain("sheet-handle");
    expect(out).toContain('aria-label="Fechar fila de música"');
    expect(out).toContain("max-[640px]:size-12");
    expect(out).toContain("Adicionar link");
    expect(out).not.toContain("YouTube Data API");
    expect(out).not.toContain('Fila indisponível."');
  });
});
