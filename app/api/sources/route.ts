import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { type SessionUser, touchSession } from "@/lib/auth/session";
import { MAX_SOURCE_UPLOAD_BYTES, MAX_UPLOAD_BYTES } from "@/lib/constants";
import { getUserDb } from "@/lib/db";
import { ingestSource } from "@/lib/ingestion/pipeline";
import { resolveModel } from "@/lib/models";
import { headStorageObject, putStorageObject } from "@/lib/storage";
import { getErrorMessage, slugify, truncate } from "@/lib/utils";
import {
  firstZodError,
  textSourceSchema,
  uploadedSourceSchema,
  urlSourceSchema,
  youtubeSourceSchema,
} from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

const FILE_KINDS: Record<string, "PDF" | "DOCX" | "TXT" | "MARKDOWN"> = {
  pdf: "PDF",
  docx: "DOCX",
  txt: "TXT",
  md: "MARKDOWN",
  markdown: "MARKDOWN",
};

const AUDIO_EXTENSIONS = new Set(["mp3", "m4a", "wav", "ogg", "oga", "webm", "aac", "flac"]);

function extensionOf(name: string): string {
  const parts = name.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}

function safeFilename(name: string): string {
  const slug = slugify(name);
  return slug.length > 0 ? slug : "datei";
}

export async function POST(request: Request): Promise<Response> {
  const user = await touchSession();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  if (request.headers.get("content-type")?.includes("application/json")) {
    return createUploadedSource(request, user);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const notebookId = formData.get("notebookId");
  const mode = formData.get("mode");

  if (typeof notebookId !== "string" || notebookId.length === 0) {
    return Response.json({ error: "Notebook fehlt." }, { status: 400 });
  }

  const db = getUserDb(user);
  const notebook = await db.notebook.findFirst({
    where: { id: notebookId },
    select: { id: true },
  });

  if (!notebook) {
    return Response.json({ error: "Notebook nicht gefunden." }, { status: 404 });
  }

  try {
    if (mode === "text") {
      const parsed = textSourceSchema.safeParse({
        notebookId,
        title: formData.get("title"),
        content: formData.get("content"),
      });
      if (!parsed.success) {
        return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
      }

      const source = await db.source.create({
        data: {
          notebookId,
          kind: "TEXT",
          status: "PENDING",
          title: parsed.data.title,
          content: parsed.data.content,
          wordCount: 0,
        },
      });

      scheduleIngestion(source.id, user);
      revalidatePath(`/notebooks/${notebookId}`);
      return Response.json({ sourceId: source.id }, { status: 201 });
    }

    if (mode === "url" || mode === "youtube") {
      const schema = mode === "url" ? urlSourceSchema : youtubeSourceSchema;
      const parsed = schema.safeParse({
        notebookId,
        url: formData.get("url"),
        title: formData.get("title") || undefined,
      });
      if (!parsed.success) {
        return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
      }

      const youtubeModel = resolveModel(
        "youtube",
        typeof formData.get("youtubeModel") === "string"
          ? (formData.get("youtubeModel") as string)
          : undefined,
      );
      const url = new URL(parsed.data.url);
      const fallbackTitle =
        mode === "youtube" ? "YouTube-Video" : truncate(url.hostname.replace(/^www\./, ""), 120);

      const source = await db.source.create({
        data: {
          notebookId,
          kind: mode === "youtube" ? "YOUTUBE" : "URL",
          status: "PENDING",
          title: parsed.data.title || fallbackTitle,
          originalUrl: parsed.data.url,
          wordCount: 0,
        },
      });

      scheduleIngestion(source.id, user, { youtubeModel });
      revalidatePath(`/notebooks/${notebookId}`);
      return Response.json({ sourceId: source.id }, { status: 201 });
    }

    if (mode === "file" || mode === "audio") {
      const transcriptionModel = resolveModel(
        "transcription",
        typeof formData.get("transcriptionModel") === "string"
          ? (formData.get("transcriptionModel") as string)
          : undefined,
      );
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return Response.json({ error: "Bitte wähle eine Datei aus." }, { status: 400 });
      }

      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        return Response.json(
          { error: "Die Datei ist zu groß. Maximal erlaubt sind 4 MB." },
          { status: 400 },
        );
      }

      const extension = extensionOf(file.name);
      const isAudio =
        mode === "audio" || file.type.startsWith("audio/") || AUDIO_EXTENSIONS.has(extension);

      let kind: "AUDIO" | "PDF" | "DOCX" | "TXT" | "MARKDOWN";
      if (isAudio) {
        if (!AUDIO_EXTENSIONS.has(extension) && !file.type.startsWith("audio/")) {
          return Response.json(
            { error: "Dieses Audioformat wird nicht unterstützt." },
            { status: 400 },
          );
        }
        kind = "AUDIO";
      } else {
        const fileKind = FILE_KINDS[extension];
        if (!fileKind) {
          return Response.json(
            { error: "Unterstützt werden PDF, DOCX, TXT, MD und Audiodateien." },
            { status: 400 },
          );
        }
        kind = fileKind;
      }

      const buffer = new Uint8Array(await file.arrayBuffer());
      const storageKey = await putStorageObject(
        `sources/${user.id}/${notebookId}/${randomUUID()}-${safeFilename(file.name)}.${extension || "bin"}`,
        Buffer.from(buffer),
        file.type || "application/octet-stream",
      );

      const providedTitle = formData.get("title");
      const title =
        typeof providedTitle === "string" && providedTitle.trim().length > 0
          ? truncate(providedTitle.trim(), 300)
          : truncate(file.name, 300);

      const source = await db.source.create({
        data: {
          notebookId,
          kind,
          status: "PENDING",
          title,
          storageKey,
          fileName: file.name,
          mimeType: file.type || null,
          fileSize: file.size,
          wordCount: 0,
        },
      });

      scheduleIngestion(source.id, user, {
        buffer,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        transcriptionModel,
      });
      revalidatePath(`/notebooks/${notebookId}`);
      return Response.json({ sourceId: source.id }, { status: 201 });
    }

    return Response.json({ error: "Unbekannter Quellentyp." }, { status: 400 });
  } catch {
    return Response.json({ error: `Die Quelle konnte nicht angelegt werden.` }, { status: 500 });
  }
}

async function createUploadedSource(request: Request, user: SessionUser): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = uploadedSourceSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  if (parsed.data.fileSize > MAX_SOURCE_UPLOAD_BYTES) {
    return Response.json(
      { error: "Audiodateien dürfen höchstens 25 MB groß sein." },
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

  const prefix = `sources/${user.id}/${parsed.data.notebookId}/`;
  if (!parsed.data.storageKey.startsWith(prefix)) {
    return Response.json({ error: "Ungültiger Upload." }, { status: 400 });
  }

  const extension = parsed.data.fileName.split(".").pop()?.toLowerCase() ?? "";
  const kind = AUDIO_EXTENSIONS.has(extension) ? "AUDIO" : FILE_KINDS[extension];
  if (!kind) {
    return Response.json(
      {
        error:
          "Unterstützt werden PDF, DOCX, TXT, Markdown, MP3, M4A, WAV, OGG, WebM, AAC und FLAC.",
      },
      { status: 400 },
    );
  }

  try {
    const stored = await headStorageObject(parsed.data.storageKey);
    if (stored.size <= 0) {
      return Response.json(
        { error: "Die Datei wurde nicht vollständig hochgeladen." },
        { status: 400 },
      );
    }
    if (stored.size > MAX_SOURCE_UPLOAD_BYTES) {
      return Response.json({ error: "Dateien dürfen höchstens 25 MB groß sein." }, { status: 400 });
    }

    const transcriptionModel =
      kind === "AUDIO" ? resolveModel("transcription", parsed.data.transcriptionModel) : undefined;
    const title =
      parsed.data.title && parsed.data.title.trim().length > 0
        ? truncate(parsed.data.title.trim(), 300)
        : truncate(parsed.data.fileName, 300);

    const source = await db.source.create({
      data: {
        notebookId: parsed.data.notebookId,
        kind,
        status: "PENDING",
        title,
        storageKey: parsed.data.storageKey,
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType || stored.contentType || null,
        fileSize: stored.size,
        wordCount: 0,
      },
    });

    scheduleIngestion(source.id, user, {
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType || stored.contentType || undefined,
      transcriptionModel,
    });
    revalidatePath(`/notebooks/${parsed.data.notebookId}`);
    return Response.json({ sourceId: source.id }, { status: 201 });
  } catch (error) {
    console.error("Uploaded source creation failed", getErrorMessage(error));
    return Response.json({ error: "Die Quelle konnte nicht angelegt werden." }, { status: 500 });
  }
}

function scheduleIngestion(
  sourceId: string,
  user: SessionUser,
  extra?: {
    buffer?: Uint8Array;
    fileName?: string;
    mimeType?: string;
    youtubeModel?: string;
    transcriptionModel?: string;
  },
): void {
  after(async () => {
    try {
      await ingestSource({
        sourceId,
        userId: user.id,
        userKind: user.kind,
        ...extra,
      });
    } catch (error) {
      console.error("Ingestion failed", getErrorMessage(error));
    }
  });
}
