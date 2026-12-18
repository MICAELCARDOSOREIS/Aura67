import { z } from "zod";
import type { Message } from "./chat";
import type { Directory } from "./community";

export const exportBundleSchema = z.object({
  schemaVersion: z.literal(1),
  app: z.literal("aura67"),
  mode: z.enum(["local", "remote"]),
  exportedAt: z.string().datetime(),
  spaces: z.array(z.object({ id: z.string(), name: z.string() })),
  channels: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      spaceId: z.string().nullable(),
      messages: z.array(
        z.object({
          id: z.string(),
          author: z.string(),
          body: z.string(),
          created: z.string(),
        }),
      ),
    }),
  ),
});

export type ExportBundle = z.infer<typeof exportBundleSchema>;

export function buildExportBundle(input: {
  mode: "local" | "remote";
  directory: Directory;
  messagesByRoom: Record<string, Message[]>;
  exportedAt?: string;
}): ExportBundle {
  const bundle: ExportBundle = {
    schemaVersion: 1,
    app: "aura67",
    mode: input.mode,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    spaces: input.directory.spaces.map((s) => ({ id: s.id, name: s.name })),
    channels: input.directory.channels.map((c) => ({
      id: c.id,
      name: c.name,
      spaceId: c.space_id,
      messages: (input.messagesByRoom[c.id] ?? []).map((m) => ({
        id: m.id,
        author: m.author,
        body: m.body,
        created: m.created,
      })),
    })),
  };
  return exportBundleSchema.parse(bundle);
}

export function formatExportMarkdown(bundle: ExportBundle): string {
  const lines = [
    `# Exportação aura67 (${bundle.mode === "local" ? "modo local" : "comunidade"})`,
    "",
    `- Gerado em: ${bundle.exportedAt}`,
    `- Servidores: ${bundle.spaces.length}`,
    `- Canais: ${bundle.channels.length}`,
    "",
  ];
  for (const ch of bundle.channels) {
    lines.push(`## #${ch.name}`);
    lines.push("");
    if (ch.messages.length === 0) {
      lines.push("_Sem mensagens registradas._");
    } else {
      for (const msg of ch.messages) {
        lines.push(`- **${msg.author.slice(0, 8)}** (${msg.created}): ${msg.body}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function validateExportJson(raw: string): ExportBundle {
  return exportBundleSchema.parse(JSON.parse(raw));
}
