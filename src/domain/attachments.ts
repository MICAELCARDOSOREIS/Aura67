import { z } from "zod";

export const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
] as const;

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const attachmentMetaSchema = z.object({
  filename: z.string().trim().min(1).max(180),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_ATTACHMENT_BYTES),
});

export type AttachmentMeta = z.infer<typeof attachmentMetaSchema>;

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120);
  return cleaned || "arquivo";
}

export function validateAttachment(file: {
  name: string;
  type: string;
  size: number;
}): AttachmentMeta {
  return attachmentMetaSchema.parse({
    filename: sanitizeFilename(file.name),
    mimeType: file.type,
    sizeBytes: file.size,
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
