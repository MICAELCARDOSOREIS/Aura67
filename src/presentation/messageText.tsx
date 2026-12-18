import { Fragment, type ReactNode } from "react";

/**
 * Renderização segura do corpo de uma mensagem.
 *
 * O texto do usuário nunca vira HTML: ele é quebrado em tokens
 * (texto puro, link http/https e menção @nome) e cada token vira
 * um nó React. Qualquer marcação digitada pelo usuário, como
 * `<script>` ou `<b>`, sai como texto visível, sem
 * `dangerouslySetInnerHTML` em nenhum caminho.
 */

export type MessageToken =
  | { kind: "text"; value: string }
  | { kind: "link"; value: string; href: string }
  | { kind: "mention"; value: string; name: string };

// URL http/https sem espaços nem delimitadores de marcação.
const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/gi;
// @nome: letras (com acento), números, ponto, hífen e sublinhado.
// O "@" precisa estar no início ou depois de espaço/pontuação para
// não transformar e-mails (nome@dominio) em menção.
const MENTION_PATTERN =
  /(^|[\s([{>«"'":;,.!?])@([\p{L}\p{N}][\p{L}\p{N}._-]*[\p{L}\p{N}_]|[\p{L}\p{N}])/gu;
// Pontuação que costuma encerrar a frase, não a URL.
const TRAILING_PUNCTUATION = /[.,;:!?…]+$/;
const CLOSING_PAIRS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

/** Separa a pontuação final da frase de uma URL capturada. */
function splitUrl(raw: string): { url: string; rest: string } {
  let url = raw;
  let rest = "";
  for (;;) {
    const punctuation = url.match(TRAILING_PUNCTUATION);
    if (punctuation) {
      rest = punctuation[0] + rest;
      url = url.slice(0, -punctuation[0].length);
      continue;
    }
    const last = url.at(-1) ?? "";
    const opener = CLOSING_PAIRS[last];
    // Fecha parêntese/colchete/chave só pertence à URL se houver a
    // abertura correspondente dentro dela, ex.: /wiki/PC_(computador).
    if (
      opener &&
      url.split(last).length > url.split(opener).length
    ) {
      rest = last + rest;
      url = url.slice(0, -1);
      continue;
    }
    return { url, rest };
  }
}

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Quebra o texto em tokens, preservando cada caractere original. */
export function parseMessageText(text: string): MessageToken[] {
  const tokens: MessageToken[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const previous = tokens.at(-1);
    if (previous?.kind === "text") previous.value += value;
    else tokens.push({ kind: "text", value });
  };

  // Primeiro os links: uma menção dentro de uma URL não é menção.
  const segments: { text: string; link?: string }[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index;
    const { url, rest } = splitUrl(match[0]);
    if (!isSafeHttpUrl(url)) continue;
    if (start > cursor) segments.push({ text: text.slice(cursor, start) });
    segments.push({ text: url, link: url });
    cursor = start + url.length;
    if (rest) {
      segments.push({ text: rest });
      cursor += rest.length;
    }
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });

  for (const segment of segments) {
    if (segment.link) {
      tokens.push({ kind: "link", value: segment.text, href: segment.link });
      continue;
    }
    let inner = 0;
    for (const match of segment.text.matchAll(MENTION_PATTERN)) {
      const prefix = match[1];
      const name = match[2];
      const at = match.index + prefix.length;
      pushText(segment.text.slice(inner, at));
      tokens.push({ kind: "mention", value: "@" + name, name });
      inner = at + name.length + 1;
    }
    pushText(segment.text.slice(inner));
  }
  return tokens;
}

/** Primeiro link http/https do texto, para prévia; `null` se não houver. */
export function firstMessageLink(text: string): string | null {
  for (const token of parseMessageText(text)) {
    if (token.kind === "link") return token.href;
  }
  return null;
}

/** Host legível de uma URL (sem `www.`), ou a própria URL se inválida. */
export function linkHost(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function renderWithLineBreaks(value: string, keyPrefix: string): ReactNode {
  const lines = value.split("\n");
  return lines.map((line, index) => (
    <Fragment key={`${keyPrefix}-${index}`}>
      {index > 0 && <br />}
      {line}
    </Fragment>
  ));
}

/**
 * Corpo da mensagem com links clicáveis, menções destacadas e
 * quebras de linha preservadas. `mentionNames`, quando informado,
 * limita o destaque a pessoas conhecidas (comparação sem caixa);
 * sem a lista, toda @menção é destacada.
 */
export function MessageText({
  text,
  mentionNames,
}: {
  text: string;
  mentionNames?: readonly string[];
}) {
  // Nomes de exibição têm espaços ("Maria Clara"); a menção digitada
  // costuma ser só o primeiro nome, então ele também conta.
  const known = mentionNames
    ? new Set(
        mentionNames.flatMap((name) => [
          name.toLocaleLowerCase("pt-BR"),
          name.trim().split(/\s+/)[0].toLocaleLowerCase("pt-BR"),
        ]),
      )
    : null;
  return (
    <>
      {parseMessageText(text).map((token, index) => {
        if (token.kind === "link") {
          return (
            <a
              key={index}
              href={token.href}
              target="_blank"
              rel="noopener noreferrer"
              className="message-link break-all font-medium text-cyan underline decoration-cyan/40 underline-offset-2 transition-colors hover:decoration-cyan focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan"
            >
              {token.value}
            </a>
          );
        }
        if (
          token.kind === "mention" &&
          (!known || known.has(token.name.toLocaleLowerCase("pt-BR")))
        ) {
          return (
            <span
              key={index}
              className="mention rounded-md bg-accent-strong/25 px-1 py-px font-semibold text-accent-soft"
            >
              {token.value}
            </span>
          );
        }
        return (
          <Fragment key={index}>
            {renderWithLineBreaks(token.value, `t${index}`)}
          </Fragment>
        );
      })}
    </>
  );
}
