import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  MessageText,
  firstMessageLink,
  linkHost,
  parseMessageText,
} from "./messageText";

const render = (text: string, mentionNames?: string[]) =>
  renderToStaticMarkup(createElement(MessageText, { text, mentionNames }));

describe("parseMessageText", () => {
  it("mantém texto puro como um único token", () => {
    expect(parseMessageText("olá, tudo bem?")).toEqual([
      { kind: "text", value: "olá, tudo bem?" },
    ]);
  });

  it("texto vazio não gera tokens", () => {
    expect(parseMessageText("")).toEqual([]);
  });

  it("reconhece link https no meio da frase", () => {
    expect(parseMessageText("veja https://exemplo.com/pagina agora")).toEqual([
      { kind: "text", value: "veja " },
      {
        kind: "link",
        value: "https://exemplo.com/pagina",
        href: "https://exemplo.com/pagina",
      },
      { kind: "text", value: " agora" },
    ]);
  });

  it("reconhece link http e preserva query e fragmento", () => {
    const [token] = parseMessageText("http://exemplo.com/busca?q=ipê#topo");
    expect(token).toEqual({
      kind: "link",
      value: "http://exemplo.com/busca?q=ipê#topo",
      href: "http://exemplo.com/busca?q=ipê#topo",
    });
  });

  it("não inclui pontuação final da frase no link", () => {
    for (const punctuation of [".", ",", ";", ":", "!", "?", "...", "?!"]) {
      const tokens = parseMessageText(
        `acesse https://exemplo.com${punctuation}`,
      );
      expect(tokens).toEqual([
        { kind: "text", value: "acesse " },
        {
          kind: "link",
          value: "https://exemplo.com",
          href: "https://exemplo.com",
        },
        { kind: "text", value: punctuation },
      ]);
    }
  });

  it("fecha parêntese da frase fora do link, mas mantém o da URL", () => {
    expect(parseMessageText("(https://exemplo.com/a)")).toEqual([
      { kind: "text", value: "(" },
      {
        kind: "link",
        value: "https://exemplo.com/a",
        href: "https://exemplo.com/a",
      },
      { kind: "text", value: ")" },
    ]);
    const [wiki] = parseMessageText(
      "https://pt.wikipedia.org/wiki/PC_(computador)",
    );
    expect(wiki.kind).toBe("link");
    expect(wiki.value).toBe(
      "https://pt.wikipedia.org/wiki/PC_(computador)",
    );
  });

  it("reconhece vários links na mesma mensagem", () => {
    const links = parseMessageText(
      "https://a.com e https://b.com/fim.",
    ).filter((token) => token.kind === "link");
    expect(links.map((token) => token.value)).toEqual([
      "https://a.com",
      "https://b.com/fim",
    ]);
  });

  it("não transforma outros esquemas em link", () => {
    for (const text of [
      "javascript:alert(1)",
      "data:text/html,<b>oi</b>",
      "ftp://exemplo.com/arquivo",
      "www.exemplo.com",
    ]) {
      expect(
        parseMessageText(text).some((token) => token.kind === "link"),
      ).toBe(false);
    }
  });

  it("reconhece menção no início e no meio da frase", () => {
    expect(parseMessageText("@maria oi")).toEqual([
      { kind: "mention", value: "@maria", name: "maria" },
      { kind: "text", value: " oi" },
    ]);
    expect(parseMessageText("oi @joao_pedro, beleza?")).toEqual([
      { kind: "text", value: "oi " },
      { kind: "mention", value: "@joao_pedro", name: "joao_pedro" },
      { kind: "text", value: ", beleza?" },
    ]);
  });

  it("menção aceita acento, ponto e hífen, sem engolir pontuação final", () => {
    expect(parseMessageText("fala com @maria-clara.souza.")).toEqual([
      { kind: "text", value: "fala com " },
      {
        kind: "mention",
        value: "@maria-clara.souza",
        name: "maria-clara.souza",
      },
      { kind: "text", value: "." },
    ]);
    expect(parseMessageText("@josé chegou")[0]).toEqual({
      kind: "mention",
      value: "@josé",
      name: "josé",
    });
  });

  it("não transforma e-mail em menção", () => {
    const tokens = parseMessageText("escreve para maria@exemplo.com hoje");
    expect(tokens.some((token) => token.kind === "mention")).toBe(false);
    expect(tokens).toEqual([
      { kind: "text", value: "escreve para maria@exemplo.com hoje" },
    ]);
  });

  it("@ solto ou seguido de espaço continua texto", () => {
    expect(parseMessageText("arroba @ aqui")).toEqual([
      { kind: "text", value: "arroba @ aqui" },
    ]);
  });

  it("menção dentro de URL não vira menção", () => {
    const tokens = parseMessageText("https://exemplo.com/@maria");
    expect(tokens).toEqual([
      {
        kind: "link",
        value: "https://exemplo.com/@maria",
        href: "https://exemplo.com/@maria",
      },
    ]);
  });

  it("link e menção convivem na mesma mensagem", () => {
    expect(
      parseMessageText("@maria veja https://exemplo.com!").map(
        (token) => token.kind,
      ),
    ).toEqual(["mention", "text", "link", "text"]);
  });

  it("preserva todos os caracteres originais", () => {
    const samples = [
      "linha um\nlinha dois @maria https://exemplo.com/a.",
      "(veja https://exemplo.com) e fala com @joao!",
      "<b>negrito</b> & \"aspas\" 'simples'",
      "emoji 😀 e @maria 🎉 https://exemplo.com/🎉",
    ];
    for (const sample of samples) {
      expect(
        parseMessageText(sample)
          .map((token) => token.value)
          .join(""),
      ).toBe(sample);
    }
  });
});

describe("MessageText (renderização)", () => {
  it("link sai clicável, em nova aba e sem vazar a janela", () => {
    const html = render("veja https://exemplo.com agora");
    expect(html).toContain('href="https://exemplo.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(">https://exemplo.com</a>");
  });

  it("menção sai destacada com a classe mention", () => {
    const html = render("oi @maria");
    expect(html).toContain('class="mention');
    expect(html).toContain(">@maria</span>");
  });

  it("com lista de nomes, só destaca quem é conhecido", () => {
    const html = render("oi @maria e @desconhecido", ["Maria"]);
    expect(html).toContain(">@maria</span>");
    expect(html).not.toContain(">@desconhecido</span>");
    expect(html).toContain("@desconhecido");
  });

  it("destaca pelo primeiro nome de quem tem nome composto", () => {
    const html = render("oi @maria", ["Maria Clara Almeida"]);
    expect(html).toContain(">@maria</span>");
  });

  it("preserva quebras de linha", () => {
    expect(render("um\ndois\n\ntrês")).toBe("um<br/>dois<br/><br/>três");
  });

  it("tentativa de HTML sai como texto, nunca como marcação", () => {
    const html = render('<script>alert("x")</script> e <b>oi</b>');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;oi&lt;/b&gt;");
  });

  it("aspas e & são escapados", () => {
    const html = render('a & b "c"');
    expect(html).toContain("a &amp; b &quot;c&quot;");
  });

  it("texto puro e emoji grande passam intactos", () => {
    expect(render("😀🎉")).toBe("😀🎉");
    expect(render("só texto")).toBe("só texto");
  });
});

describe("firstMessageLink e linkHost", () => {
  it("devolve o primeiro link ou null", () => {
    expect(firstMessageLink("sem link @maria")).toBeNull();
    expect(
      firstMessageLink("a https://um.com b https://dois.com"),
    ).toBe("https://um.com");
  });

  it("host legível sem www", () => {
    expect(linkHost("https://www.exemplo.com/pagina")).toBe("exemplo.com");
    expect(linkHost("https://sub.exemplo.com")).toBe("sub.exemplo.com");
    expect(linkHost("não é url")).toBe("não é url");
  });
});
