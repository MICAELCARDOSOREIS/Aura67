import { formatBytes, validateAttachment } from "../domain/attachments";
import { client, isLocalGuest } from "./container";
import { recordEvent } from "./telemetry";

export type UploadedAttachment = {
  objectKey: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

export async function uploadAttachment(
  room: string,
  file: File,
  messageId: string,
): Promise<UploadedAttachment> {
  const meta = validateAttachment(file);
  if (!client || isLocalGuest())
    throw Error("Upload de arquivos requer conta conectada");
  const start = performance.now();
  const { data, error } = await client.functions.invoke("upload", {
    body: {
      action: "put",
      room,
      filename: meta.filename,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
    },
  });
  if (error || !data?.url || !data?.objectKey) {
    recordEvent("upload", "presign_failed", { ok: false });
    throw Error("Upload indisponível. Verifique o Cloudflare R2.");
  }
  const putRes = await fetch(data.url, {
    method: "PUT",
    headers: { "Content-Type": meta.mimeType },
    body: file,
  });
  if (!putRes.ok) {
    recordEvent("upload", "put_failed", { ok: false });
    throw Error("Falha ao enviar arquivo ao R2.");
  }
  const { error: dbError } = await client.rpc("send_attachment", {
    msg_id: messageId,
    channel_id: room,
    storage_key: data.objectKey,
    label: `Anexo: ${meta.filename} (${formatBytes(meta.sizeBytes)})`,
    file_name: meta.filename,
    content_type: meta.mimeType,
    bytes: meta.sizeBytes,
  });
  if (dbError) {
    recordEvent("upload", "metadata_failed", { ok: false });
    throw dbError;
  }
  recordEvent("upload", "uploaded", {
    durationMs: performance.now() - start,
    ok: true,
  });
  return {
    objectKey: data.objectKey,
    filename: meta.filename,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
  };
}

export async function downloadAttachment(room: string, objectKey: string) {
  if (!client || isLocalGuest()) throw Error("Conta desconectada");
  const { data, error } = await client.functions.invoke("upload", {
    body: { action: "get", room, objectKey },
  });
  if (error || !data?.url) throw Error("Anexo indisponível");
  const response = await fetch(data.url, { credentials: "omit" });
  if (!response.ok) throw Error("Falha ao baixar anexo");
  return response.blob();
}
