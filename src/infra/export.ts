import type { Directory } from "../domain/community";
import type { Message } from "../domain/chat";
import { buildExportBundle, formatExportMarkdown } from "../domain/export";
import { chat, client, isLocalGuest } from "./container";

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportWorkspace(
  directory: Directory,
  format: "json" | "markdown",
) {
  const entries = await Promise.all(
    directory.channels.map(async (c): Promise<[string, Message[]]> => {
      return [c.id, await chat.history(c.id)];
    }),
  );
  const bundle = buildExportBundle({
    mode: client && !isLocalGuest() ? "remote" : "local",
    directory,
    messagesByRoom: Object.fromEntries(entries),
  });
  const stamp = bundle.exportedAt.slice(0, 10);
  if (format === "json") {
    triggerDownload(
      JSON.stringify(bundle, null, 2),
      `aura67-backup-${stamp}.json`,
      "application/json;charset=utf-8",
    );
  } else {
    triggerDownload(
      formatExportMarkdown(bundle),
      `aura67-backup-${stamp}.md`,
      "text/markdown;charset=utf-8",
    );
  }
  return bundle;
}
