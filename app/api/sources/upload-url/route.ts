import { randomUUID } from "node:crypto";
import { touchSession } from "@/lib/auth/session";
import { MAX_AUDIO_UPLOAD_BYTES } from "@/lib/constants";
import { getUserDb } from "@/lib/db";
import { createStorageUploadUrl } from "@/lib/storage";
import { slugify } from "@/lib/utils";
import { audioUploadUrlSchema, firstZodError } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 30;

const AUDIO_MIME_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  webm: "audio/webm",
  aac: "audio/aac",
  flac: "audio/flac",
};

export async function POST(request: Request): Promise<Response> {
  const user = await touchSession();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = audioUploadUrlSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  if (parsed.data.fileSize > MAX_AUDIO_UPLOAD_BYTES) {
    return Response.json(
      { error: "Audiodateien dürfen höchstens 25 MB groß sein." },
      { status: 400 },
    );
  }

  const extension = parsed.data.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!AUDIO_MIME_TYPES[extension]) {
    return Response.json(
      { error: "Unterstützt werden MP3, M4A, WAV, OGG, WebM, AAC und FLAC." },
      { status: 400 },
    );
  }

  const db = getUserDb(user);
  const notebook = await db.notebook.findFirst({
    where: { id: parsed.data.notebookId },
    select: { id: true },
  });
  if (!notebook) {
    return Response.json({ error: "Notebook nicht gefunden." }, { status: 404 });
  }

  const contentType = parsed.data.mimeType.startsWith("audio/")
    ? parsed.data.mimeType
    : AUDIO_MIME_TYPES[extension];
  const fileName = slugify(parsed.data.fileName) || "audio";
  const storageKey = `sources/${user.id}/${parsed.data.notebookId}/${randomUUID()}-${fileName}.${extension}`;

  try {
    const uploadUrl = await createStorageUploadUrl(storageKey, contentType);
    return Response.json({ uploadUrl, storageKey, contentType });
  } catch {
    return Response.json({ error: "Der Upload konnte nicht vorbereitet werden." }, { status: 500 });
  }
}
