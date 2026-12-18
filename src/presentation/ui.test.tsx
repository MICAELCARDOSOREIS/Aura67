import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Hash, Users } from "lucide-react";
import {
  Avatar,
  Badge,
  BottomSheet,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  Notice,
  SectionHeader,
  SkeletonRows,
  Spinner,
  Toast,
  avatarInitials,
  avatarTone,
  cx,
  presenceMeta,
} from "./ui";
import { Button } from "./button";

/**
 * Sem testing-library/jsdom no projeto: renderizamos para HTML estático
 * (react-dom/server) e afirmamos o contrato acessível — nomes, papéis,
 * associações de erro e alvos mínimos — que o navegador expõe.
 */
const html = (node: React.ReactNode) => renderToStaticMarkup(<>{node}</>);

describe("funções puras da biblioteca ui", () => {
  it("cx junta só classes verdadeiras", () => {
    expect(cx("a", false, null, undefined, "b")).toBe("a b");
    expect(cx()).toBe("");
  });

  it("avatarInitials usa a primeira letra visível, maiúscula", () => {
    expect(avatarInitials("ana maria")).toBe("A");
    expect(avatarInitials("  érica")).toBe("É");
    expect(avatarInitials("")).toBe("?");
    expect(avatarInitials("   ")).toBe("?");
  });

  it("avatarTone é determinístico e vem da paleta roxo/ciano", () => {
    expect(avatarTone("Ana")).toBe(avatarTone("Ana"));
    expect(avatarTone("Ana")).toContain("linear-gradient");
    const tones = new Set(
      ["Ana", "Bia", "Caio", "Duda", "Enzo", "Fefa", "Gabi", "Heitor"].map(
        avatarTone,
      ),
    );
    expect(tones.size).toBeGreaterThan(1);
  });

  it("presenceMeta cobre todos os estados com rótulo em português", () => {
    expect(Object.keys(presenceMeta).sort()).toEqual(
      ["Ausente", "Invisível", "Offline", "Ocupado", "Online"].sort(),
    );
    for (const meta of Object.values(presenceMeta)) {
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.dot).toMatch(/^bg-/);
    }
  });
});

describe("Avatar acessível", () => {
  it("expõe nome e presença, com ponto decorativo oculto", () => {
    const out = html(<Avatar name="Ana" status="Online" />);
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-label="Ana · Disponível"');
    expect(out).toContain('data-presence="Online"');
    expect(out).toContain('title="Ana · Disponível"');
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain(">A<");
  });

  it("com foto, a imagem é decorativa (nome vem do contêiner)", () => {
    const out = html(
      <Avatar name="Ana" src="data:image/jpeg;base64,AAAA" status="Ausente" />,
    );
    expect(out).toContain('alt=""');
    expect(out).toContain('aria-label="Ana · Ausente"');
    expect(html(<Avatar name="Ana" status="Offline" />)).toContain(
      'aria-label="Ana · Desconectado"',
    );
  });

  it("decorativo some da árvore de acessibilidade", () => {
    const out = html(<Avatar name="Ana" status="Online" decorative />);
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toContain('role="img"');
    expect(out).not.toContain('aria-label="Ana');
  });

  it("falando ganha anel de destaque", () => {
    expect(html(<Avatar name="Ana" speaking />)).toContain("ring-cyan");
    expect(html(<Avatar name="Ana" />)).not.toContain("ring-cyan");
  });
});

describe("IconButton", () => {
  it("label vira aria-label e tooltip, alvo de 44px e foco visível", () => {
    const out = html(
      <IconButton label="Fechar fila de música">
        <Hash size={18} />
      </IconButton>,
    );
    expect(out).toContain('aria-label="Fechar fila de música"');
    expect(out).toContain('title="Fechar fila de música"');
    expect(out).toContain("size-11");
    expect(out).toContain("ui-icon-button");
    expect(out).toContain('data-variant="ghost"');
    expect(out).toContain("focus-visible:outline-cyan");
    expect(out).toContain('type="button"');
  });

  it("tooltip pode diferir do nome acessível; badge é só visual", () => {
    const out = html(
      <IconButton
        label="Mensagens diretas (3 pedidos)"
        tooltip="Mensagens diretas"
        badge={3}
      >
        <Users size={18} />
      </IconButton>,
    );
    expect(out).toContain('title="Mensagens diretas"');
    expect(out).toContain(">3<");
    expect(out).toContain('aria-hidden="true"');
  });

  it("badge acima de 99 é resumido e zero não aparece", () => {
    expect(
      html(
        <IconButton label="Avisos" badge={150}>
          <Users size={18} />
        </IconButton>,
      ),
    ).toContain("99+");
    expect(
      html(
        <IconButton label="Avisos" badge={0}>
          <Users size={18} />
        </IconButton>,
      ),
    ).not.toContain(">0<");
  });
});

describe("Button", () => {
  it("mantém ganchos legados, alvo de 44px e variantes", () => {
    const primary = html(<Button>Salvar</Button>);
    expect(primary).toContain("app-button--primary");
    expect(primary).toContain("min-h-11");
    expect(primary).toContain('data-slot="button"');
    expect(html(<Button variant="danger">Sair</Button>)).toContain(
      "app-button--danger",
    );
    expect(html(<Button variant="ghost">Cancelar</Button>)).toContain(
      "app-button--ghost",
    );
  });

  it("ocupado desabilita, marca aria-busy e mantém o rótulo", () => {
    const out = html(<Button busy>Salvando…</Button>);
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('disabled=""');
    expect(out).toContain("Salvando…");
    expect(out).toContain('data-variant="default"');
  });

  it("sem type explícito continua submit dentro de formulário", () => {
    expect(html(<Button>Buscar</Button>)).not.toContain('type="button"');
    expect(html(<Button type="button">Fechar</Button>)).toContain(
      'type="button"',
    );
  });
});

describe("Field associa rótulo, ajuda e erro ao controle", () => {
  it("ajuda entra no aria-describedby e o label aponta para o campo", () => {
    const out = html(
      <Field label="Seu apelido" hint="Aparece nas mensagens." counter="3/32">
        <Input id="apelido" defaultValue="Ana" />
      </Field>,
    );
    expect(out).toContain('for="apelido"');
    expect(out).toContain('aria-describedby="apelido-hint"');
    expect(out).toContain('id="apelido-hint"');
    expect(out).toContain("Aparece nas mensagens.");
    expect(out).not.toContain('aria-invalid="true"');
  });

  it("erro substitui a ajuda, marca aria-invalid e anuncia com alert", () => {
    const out = html(
      <Field label="ID de amizade" hint="Cole o ID." error="ID inválido.">
        <Input id="fid" />
      </Field>,
    );
    expect(out).toContain('aria-describedby="fid-error"');
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('role="alert"');
    expect(out).toContain("ID inválido.");
    expect(out).not.toContain("Cole o ID.");
  });

  it("campo obrigatório é sinalizado no rótulo", () => {
    const out = html(
      <Field label="Nome do canal">
        <Input id="canal" required />
      </Field>,
    );
    expect(out).toContain("(obrigatório)");
    expect(out).toContain("ui-field-control");
  });

  it("gera id quando o controle não tem um", () => {
    const out = html(
      <Field label="Nome do canal">
        <Input placeholder="Nome do canal" />
      </Field>,
    );
    const match = out.match(/for="([^"]+)"/);
    expect(match).not.toBeNull();
    expect(out).toContain(`id="${match![1]}"`);
  });
});

describe("estados vazios, erro, aviso e carregamento", () => {
  it("EmptyState tem título, descrição e ação", () => {
    const out = html(
      <EmptyState
        icon={Users}
        title="Sua lista de amigos começa aqui"
        description="Adicione alguém pelo ID."
        action={<Button>Adicionar amigo</Button>}
      />,
    );
    expect(out).toContain("Sua lista de amigos começa aqui");
    expect(out).toContain("Adicione alguém pelo ID.");
    expect(out).toContain("Adicionar amigo");
  });

  it("ErrorState anuncia como alert e oferece tentar de novo", () => {
    const out = html(
      <ErrorState
        title="Erro ao carregar"
        message="Confira a conexão."
        onRetry={() => {}}
      />,
    );
    expect(out).toContain('role="alert"');
    expect(out).toContain("Tentar novamente");
    expect(
      html(
        <ErrorState title="Fila indisponível" message="Fila indisponível." />,
      ),
    ).not.toContain("Tentar novamente");
  });

  it("Notice usa live region educada, e assertiva só para erro", () => {
    const ok = html(<Notice tone="success">Link copiado.</Notice>);
    expect(ok).toContain('role="status"');
    expect(ok).toContain('aria-live="polite"');
    const bad = html(<Notice tone="error">Não foi possível salvar.</Notice>);
    expect(bad).toContain('role="alert"');
    expect(bad).toContain('aria-live="assertive"');
  });

  it("SkeletonRows anuncia uma vez e esconde os blocos decorativos", () => {
    const out = html(<SkeletonRows rows={3} label="Carregando fila…" />);
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain("Carregando fila…");
    expect(out.match(/animate-pulse/g)?.length).toBeGreaterThan(0);
    expect(out).toContain("motion-safe:animate-pulse");
  });
});

describe("ConfirmDialog", () => {
  it("é um dialog rotulado com descrição e ações claras", () => {
    const out = html(
      <ConfirmDialog
        open={false}
        title="Sair neste dispositivo?"
        description="Os rascunhos serão apagados."
        confirmLabel="Sair"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(out).toContain("<dialog");
    expect(out).toMatch(/aria-labelledby="[^"]+-title"/);
    expect(out).toMatch(/aria-describedby="[^"]+-description"/);
    expect(out).toContain("Sair neste dispositivo?");
    expect(out).toContain("Os rascunhos serão apagados.");
    expect(out).toContain(">Cancelar<");
    expect(out).toContain(">Sair<");
    expect(out).toContain("app-button--danger");
    // Folha inferior no celular, com alça e alvos de 48px nas ações.
    expect(out).toContain("bottom-sheet ui-confirm-dialog");
    expect(out).toContain("bottom-sheet__handle");
    expect(out.match(/min-h-12 min-w-12/g)?.length).toBe(2);
  });

  it("ocupado desabilita as duas ações", () => {
    const out = html(
      <ConfirmDialog
        open={false}
        busy
        title="Recusar este pedido?"
        description="O pedido será recusado."
        confirmLabel="Recusar"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(out.match(/disabled=""/g)?.length).toBe(2);
  });
});

describe("SectionHeader e Badge", () => {
  it("título com contagem e descrição", () => {
    const out = html(
      <SectionHeader
        icon={Users}
        title="Pedidos recebidos"
        count={2}
        description="Quem quer ser seu amigo."
      />,
    );
    expect(out).toContain("<h3");
    expect(out).toContain("Pedidos recebidos");
    expect(out).toContain(">2<");
    expect(out).toContain(", 2 itens");
    expect(out).toContain("Quem quer ser seu amigo.");
  });

  it("badge ao vivo pulsa só com motion-safe", () => {
    const out = html(
      <Badge tone="live" pulse>
        AO VIVO
      </Badge>,
    );
    expect(out).toContain("AO VIVO");
    expect(out).toContain("motion-safe:animate-pulse");
  });
});

describe("Toast, folha inferior e indicador", () => {
  it("Toast usa a classe de estado e live region conforme o tom", () => {
    const ok = html(<Toast tone="success">Link copiado.</Toast>);
    expect(ok).toContain("state-toast state-toast--success");
    expect(ok).toContain('role="status"');
    expect(ok).toContain('aria-live="polite"');
    const bad = html(<Toast tone="error">Não foi possível salvar.</Toast>);
    expect(bad).toContain("state-toast--error");
    expect(bad).toContain('role="alert"');
    expect(bad).toContain('aria-live="assertive"');
  });

  it("BottomSheet é um dialog rotulado com fechar claro e rodapé", () => {
    const out = html(
      <BottomSheet
        open={false}
        title="Detalhes do canal"
        description="Quem pode participar e como entrar."
        footer={<Button>Entrar no canal</Button>}
        onClose={() => {}}
      >
        <p>Conteúdo da folha.</p>
      </BottomSheet>,
    );
    expect(out).toContain("<dialog");
    expect(out).toContain("bottom-sheet");
    expect(out).toMatch(/aria-labelledby="[^"]+-title"/);
    expect(out).toMatch(/aria-describedby="[^"]+-description"/);
    expect(out).toContain("Detalhes do canal");
    expect(out).toContain('aria-label="Fechar"');
    expect(out).toContain("bottom-sheet__handle");
    expect(out).toContain("Entrar no canal");
  });

  it("Spinner sem rótulo visível ainda anuncia o carregamento", () => {
    const out = html(<Spinner label="" />);
    expect(out).toContain('role="status"');
    expect(out).toContain("Carregando…");
    expect(html(<Spinner label="Buscando…" />)).toContain("Buscando…");
  });

  it("ErrorState ocupado troca o rótulo da ação", () => {
    const out = html(
      <ErrorState message="Confira a conexão." busy onRetry={() => {}} />,
    );
    expect(out).toContain("Tentando de novo…");
    expect(out).toContain('aria-busy="true"');
  });
});
