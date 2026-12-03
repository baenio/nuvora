"use server";

import { redirect } from "next/navigation";
import { ensureAnonymousWorkspace } from "@/lib/auth/anonymous";
import { LOCAL_EMBEDDING_MODEL } from "@/lib/constants";
import { getUserDb } from "@/lib/db";
import { localEmbed } from "@/lib/embeddings";
import { getSharedNotebook } from "@/lib/notebooks";
import type { ActionResult } from "@/lib/types";
import { truncate } from "@/lib/utils";
import { shareTokenSchema } from "@/lib/validation";

export async function copySharedNotebook(shareToken: string): Promise<ActionResult> {
  const parsed = shareTokenSchema.safeParse(shareToken);
  if (!parsed.success) {
    return { ok: false, error: "Dieser Freigabelink ist ungültig." };
  }

  let copiedNotebookId: string | null = null;

  try {
    const { user } = await ensureAnonymousWorkspace();
    const shared = await getSharedNotebook(parsed.data);

    if (!shared) {
      return { ok: false, error: "Dieses Notebook ist nicht mehr verfügbar." };
    }

    const db = getUserDb(user);
    const notebook = await db.notebook.create({
      data: {
        ownerId: user.id,
        title: truncate(`${shared.title} (Kopie)`, 160),
        description: shared.description,
      },
    });

    for (const source of shared.sources) {
      const created = await db.source.create({
        data: {
          notebookId: notebook.id,
          kind: source.kind,
          status: "READY",
          title: truncate(source.title, 300),
          originalUrl: source.originalUrl,
          fileName: source.fileName,
          mimeType: source.mimeType,
          fileSize: source.fileSize,
          content: source.content,
          wordCount: source.wordCount,
          metadata: source.metadata ?? undefined,
        },
      });

      if (source.chunks.length > 0) {
        await db.chunk.createMany({
          data: source.chunks.map((chunk, index) => ({
            sourceId: created.id,
            notebookId: notebook.id,
            index,
            content: chunk.content,
            startOffset: chunk.startOffset,
            endOffset: chunk.endOffset,
            page: chunk.page,
            tokenCount: Math.max(1, Math.ceil(chunk.content.length / 4)),
            embedding: localEmbed(chunk.content),
            embeddingModel: LOCAL_EMBEDDING_MODEL,
          })),
        });
      } else if (source.content.length > 0) {
        await db.chunk.create({
          data: {
            sourceId: created.id,
            notebookId: notebook.id,
            index: 0,
            content: source.content,
            startOffset: 0,
            endOffset: source.content.length,
            page: null,
            tokenCount: Math.max(1, Math.ceil(source.content.length / 4)),
            embedding: localEmbed(source.content),
            embeddingModel: LOCAL_EMBEDDING_MODEL,
          },
        });
      }
    }

    for (const output of shared.outputs) {
      await db.studioOutput.create({
        data: {
          notebookId: notebook.id,
          kind: output.kind,
          title: output.title,
          content: output.content,
        },
      });
    }

    copiedNotebookId = notebook.id;
  } catch (error) {
    console.error("Copying shared notebook failed", error);
    return {
      ok: false,
      error: "Das Notebook konnte nicht in dein Konto kopiert werden.",
    };
  }

  redirect(`/notebooks/${copiedNotebookId}`);
}
