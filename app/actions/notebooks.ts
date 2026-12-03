"use server";

import { randomBytes } from "node:crypto";
import { del } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { maybeGenerateAutoSummary } from "@/lib/ai/studio";
import { storedAudioScriptSchema } from "@/lib/audio-schema";
import { touchSession } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { ingestSource } from "@/lib/ingestion/pipeline";
import type {
  ActionResult,
  CreateNotebookResult,
  CreateNoteResult,
  ShareLinkResult,
} from "@/lib/types";
import { getErrorMessage, truncate } from "@/lib/utils";
import {
  audioDeleteSchema,
  discoveryAddSchema,
  firstZodError,
  notebookCreateSchema,
  notebookIdSchema,
  notebookRenameSchema,
  notebookUpdateSchema,
  noteCreateSchema,
  noteIdSchema,
  noteToSourceSchema,
  noteUpdateSchema,
  sourceDeleteSchema,
  studioDeleteSchema,
} from "@/lib/validation";

async function currentUser() {
  return touchSession();
}

function authError(): ActionResult {
  return {
    ok: false,
    error: "Deine Sitzung ist abgelaufen. Bitte lade die Seite neu.",
  };
}

export async function createNotebook(
  title: string,
  description?: string,
): Promise<CreateNotebookResult> {
  const user = await currentUser();
  if (!user) {
    return { ok: false, error: "Deine Sitzung ist abgelaufen." };
  }

  const parsed = notebookCreateSchema.safeParse({ title, description });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const notebook = await getUserDb(user).notebook.create({
      data: {
        ownerId: user.id,
        title: parsed.data.title,
        description: parsed.data.description || null,
      },
    });
    revalidatePath("/notebooks");
    return { ok: true, id: notebook.id };
  } catch {
    return {
      ok: false,
      error: `Das Notebook konnte nicht erstellt werden.`,
    };
  }
}

export async function renameNotebook(notebookId: string, title: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = notebookRenameSchema.safeParse({ notebookId, title });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    await getUserDb(user).notebook.update({
      where: { id: parsed.data.notebookId },
      data: { title: parsed.data.title },
    });
    revalidatePath("/notebooks");
    revalidatePath(`/notebooks/${parsed.data.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Der Name konnte nicht geändert werden.`,
    };
  }
}

export async function updateNotebook(
  notebookId: string,
  data: { title?: string; description?: string | null; emoji?: string },
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = notebookUpdateSchema.safeParse({ notebookId, ...data });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    await getUserDb(user).notebook.update({
      where: { id: parsed.data.notebookId },
      data: {
        ...(parsed.data.title ? { title: parsed.data.title } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
        ...(parsed.data.emoji ? { emoji: parsed.data.emoji } : {}),
      },
    });
    revalidatePath("/notebooks");
    revalidatePath(`/notebooks/${parsed.data.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Das Notebook konnte nicht aktualisiert werden.`,
    };
  }
}

export async function deleteNotebook(notebookId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = notebookIdSchema.safeParse({ notebookId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    await getUserDb(user).notebook.delete({ where: { id: parsed.data.notebookId } });
    revalidatePath("/notebooks");
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Das Notebook konnte nicht gelöscht werden.`,
    };
  }
}

export async function createShareLink(notebookId: string): Promise<ShareLinkResult> {
  const user = await currentUser();
  if (!user) {
    return { ok: false, error: "Deine Sitzung ist abgelaufen." };
  }

  const parsed = notebookIdSchema.safeParse({ notebookId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const notebook = await db.notebook.findFirst({
      where: { id: parsed.data.notebookId },
      select: { id: true, shareToken: true },
    });

    if (!notebook) {
      return { ok: false, error: "Notebook nicht gefunden." };
    }

    if (notebook.shareToken) {
      return { ok: true, token: notebook.shareToken };
    }

    const token = randomBytes(24).toString("base64url");
    await db.notebook.update({
      where: { id: notebook.id },
      data: { shareToken: token },
    });
    revalidatePath(`/notebooks/${notebook.id}`);
    return { ok: true, token };
  } catch {
    return {
      ok: false,
      error: `Der Freigabelink konnte nicht erstellt werden.`,
    };
  }
}

export async function revokeShareLink(notebookId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = notebookIdSchema.safeParse({ notebookId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    await getUserDb(user).notebook.update({
      where: { id: parsed.data.notebookId },
      data: { shareToken: null },
    });
    revalidatePath(`/notebooks/${parsed.data.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Der Freigabelink konnte nicht entfernt werden.`,
    };
  }
}

export async function deleteSource(sourceId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = sourceDeleteSchema.safeParse({ sourceId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const source = await db.source.findFirst({
      where: { id: parsed.data.sourceId },
      select: { id: true, blobUrl: true, notebookId: true },
    });

    if (!source) {
      return { ok: false, error: "Quelle nicht gefunden." };
    }

    await db.source.delete({ where: { id: source.id } });

    if (source.blobUrl) {
      try {
        await del(source.blobUrl);
      } catch {
        // The database record is gone; a leftover blob is not a user-facing error.
      }
    }

    revalidatePath(`/notebooks/${source.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Quelle konnte nicht gelöscht werden.`,
    };
  }
}

export async function createNote(
  notebookId: string,
  title: string,
  content: string,
): Promise<CreateNoteResult> {
  const user = await currentUser();
  if (!user) {
    return { ok: false, error: "Deine Sitzung ist abgelaufen." };
  }

  const parsed = noteCreateSchema.safeParse({ notebookId, title, content });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const note = await getUserDb(user).note.create({
      data: {
        notebookId: parsed.data.notebookId,
        title: parsed.data.title,
        content: parsed.data.content,
      },
    });
    revalidatePath(`/notebooks/${parsed.data.notebookId}`);
    return { ok: true, id: note.id };
  } catch {
    return {
      ok: false,
      error: `Die Notiz konnte nicht erstellt werden.`,
    };
  }
}

export async function updateNote(
  noteId: string,
  data: { title?: string; content?: string; pinned?: boolean },
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = noteUpdateSchema.safeParse({ noteId, ...data });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const note = await db.note.findFirst({
      where: { id: parsed.data.noteId },
      select: { notebookId: true },
    });

    if (!note) {
      return { ok: false, error: "Notiz nicht gefunden." };
    }

    await db.note.update({
      where: { id: parsed.data.noteId },
      data: {
        ...(parsed.data.title ? { title: parsed.data.title } : {}),
        ...(parsed.data.content !== undefined ? { content: parsed.data.content } : {}),
        ...(parsed.data.pinned !== undefined ? { pinned: parsed.data.pinned } : {}),
      },
    });

    revalidatePath(`/notebooks/${note.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Notiz konnte nicht gespeichert werden.`,
    };
  }
}

export async function deleteNote(noteId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = noteIdSchema.safeParse({ noteId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const note = await db.note.findFirst({
      where: { id: parsed.data.noteId },
      select: { notebookId: true },
    });
    if (!note) {
      return { ok: false, error: "Notiz nicht gefunden." };
    }
    await db.note.delete({ where: { id: parsed.data.noteId } });
    revalidatePath(`/notebooks/${note.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Notiz konnte nicht gelöscht werden.`,
    };
  }
}

export async function noteToSource(noteId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = noteToSourceSchema.safeParse({ noteId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const note = await db.note.findFirst({
      where: { id: parsed.data.noteId },
      select: { id: true, notebookId: true, title: true, content: true },
    });

    if (!note) {
      return { ok: false, error: "Notiz nicht gefunden." };
    }

    const source = await db.source.create({
      data: {
        notebookId: note.notebookId,
        kind: "NOTE",
        status: "PENDING",
        title: truncate(note.title, 300),
        content: note.content,
        wordCount: 0,
      },
    });

    after(async () => {
      try {
        await ingestSource({
          sourceId: source.id,
          userId: user.id,
          userKind: user.kind,
        });
        await maybeGenerateAutoSummary(user, note.notebookId);
      } catch (error) {
        console.error("Note ingestion failed", getErrorMessage(error));
      }
    });

    revalidatePath(`/notebooks/${note.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Notiz konnte nicht in eine Quelle umgewandelt werden.`,
    };
  }
}

export async function addDiscoveryAsSource(
  notebookId: string,
  title: string,
  url: string,
  reason?: string,
): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = discoveryAddSchema.safeParse({
    notebookId,
    title,
    url,
    reason,
    kind: "WIKIPEDIA",
  });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const source = await db.source.create({
      data: {
        notebookId: parsed.data.notebookId,
        kind: "URL",
        status: "PENDING",
        title: truncate(parsed.data.title, 300),
        originalUrl: parsed.data.url,
        wordCount: 0,
      },
    });

    after(async () => {
      try {
        await ingestSource({
          sourceId: source.id,
          userId: user.id,
          userKind: user.kind,
        });
        await maybeGenerateAutoSummary(user, notebookId);
      } catch (error) {
        console.error("Discovery ingestion failed", getErrorMessage(error));
      }
    });

    revalidatePath(`/notebooks/${notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Quelle konnte nicht hinzugefügt werden.`,
    };
  }
}

export async function deleteStudioOutput(outputId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = studioDeleteSchema.safeParse({ outputId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const output = await db.studioOutput.findFirst({
      where: { id: parsed.data.outputId },
      select: { notebookId: true },
    });
    if (!output) {
      return { ok: false, error: "Ausgabe nicht gefunden." };
    }
    await db.studioOutput.delete({ where: { id: parsed.data.outputId } });
    revalidatePath(`/notebooks/${output.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Ausgabe konnte nicht gelöscht werden.`,
    };
  }
}

export async function deleteAudioOverview(audioId: string): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) {
    return authError();
  }

  const parsed = audioDeleteSchema.safeParse({ audioId });
  if (!parsed.success) {
    return { ok: false, error: firstZodError(parsed.error) };
  }

  try {
    const db = getUserDb(user);
    const audio = await db.audioOverview.findFirst({
      where: { id: parsed.data.audioId },
      select: { id: true, notebookId: true, script: true },
    });
    if (!audio) {
      return { ok: false, error: "Audio-Übersicht nicht gefunden." };
    }

    const parsedScript = storedAudioScriptSchema.safeParse(audio.script);
    const urls = parsedScript.success
      ? parsedScript.data.lines
          .map((line) => line.audioUrl)
          .filter((url): url is string => Boolean(url))
      : [];

    await db.audioOverview.delete({ where: { id: audio.id } });

    if (urls.length > 0) {
      try {
        await del(urls);
      } catch {
        // Best-effort blob cleanup.
      }
    }

    revalidatePath(`/notebooks/${audio.notebookId}`);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: `Die Audio-Übersicht konnte nicht gelöscht werden.`,
    };
  }
}
