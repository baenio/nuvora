import "server-only";

import { embedMany, transcribe } from "ai";
import { getEmbeddingModel, getTranscriptionModelById } from "@/lib/ai/provider";
import { chunkText, countWords, type PageStart } from "@/lib/chunking";
import { GATEWAY_EMBEDDING_MODEL, LOCAL_EMBEDDING_MODEL, MAX_TEXT_CHARS } from "@/lib/constants";
import { getUserDb } from "@/lib/db";
import { localEmbed } from "@/lib/embeddings";
import { getStorageObject } from "@/lib/storage";
import { truncate } from "@/lib/utils";
import { splitMp3 } from "./audio";
import { type ExtractedDocument, extractDocument, extractWebsite, extractYouTube } from "./extract";

export type IngestionInput = {
  sourceId: string;
  userId: string;
  userKind: string;
  buffer?: Uint8Array;
  fileName?: string;
  mimeType?: string;
  youtubeModel?: string;
  transcriptionModel?: string;
};

async function readStoredFile(buffer: Uint8Array | undefined, storageKey: string | null) {
  if (buffer) {
    return buffer;
  }
  if (!storageKey) {
    throw new Error("Die Datei ist nicht mehr verfügbar.");
  }

  return getStorageObject(storageKey);
}

function buildPageStarts(pages: Array<{ page: number; text: string }>): {
  content: string;
  pageStarts: PageStart[];
} {
  const pageStarts: PageStart[] = [];
  let content = "";

  for (const page of pages) {
    if (content.length > 0) {
      content += "\n\n";
    }
    pageStarts.push({ page: page.page, offset: content.length });
    content += page.text;
  }

  return { content, pageStarts };
}

async function extractSource(
  input: IngestionInput,
  source: {
    kind: string;
    originalUrl: string | null;
    storageKey: string | null;
    content: string;
    fileName: string | null;
    mimeType: string | null;
  },
): Promise<ExtractedDocument> {
  if (source.kind === "URL") {
    if (!source.originalUrl) {
      throw new Error("Die Quell-URL fehlt.");
    }
    return extractWebsite(source.originalUrl);
  }

  if (source.kind === "YOUTUBE") {
    if (!source.originalUrl) {
      throw new Error("Die YouTube-URL fehlt.");
    }
    return extractYouTube(source.originalUrl, input.youtubeModel);
  }

  if (source.kind === "AUDIO") {
    const audio = await readStoredFile(input.buffer, source.storageKey);
    const isMp3 =
      source.mimeType === "audio/mpeg" || source.fileName?.toLowerCase().endsWith(".mp3") === true;
    const chunks = isMp3
      ? splitMp3(audio, Math.max(6 * 1024 * 1024, Math.ceil(audio.length / 4)))
      : [audio];
    const results = await Promise.all(
      chunks.map((chunk) =>
        transcribe({
          model: getTranscriptionModelById(input.transcriptionModel),
          audio: chunk,
          maxRetries: 1,
          abortSignal: AbortSignal.timeout(55_000),
        }),
      ),
    );
    const transcript = results
      .map((result) => result.text.trim())
      .filter(Boolean)
      .join("\n\n");

    return {
      title: source.fileName?.replace(/\.[^.]+$/, "") ?? null,
      content: truncate(transcript, MAX_TEXT_CHARS),
      pages: null,
      metadata: { transcribed: true, chunks: chunks.length },
    };
  }

  if (source.kind === "TEXT" || source.kind === "NOTE") {
    return {
      title: null,
      content: truncate(source.content, MAX_TEXT_CHARS),
      pages: null,
      metadata: null,
    };
  }

  const buffer = await readStoredFile(input.buffer, source.storageKey);
  const fileName = input.fileName ?? source.fileName ?? "quelle.txt";
  const mimeType = input.mimeType ?? source.mimeType ?? "application/octet-stream";
  return extractDocument({ buffer, fileName, mimeType });
}

async function embedChunks(contents: string[]): Promise<{ vectors: number[][]; model: string }> {
  if (contents.length === 0) {
    return { vectors: [], model: LOCAL_EMBEDDING_MODEL };
  }

  try {
    const embeddings: number[][] = [];

    for (let index = 0; index < contents.length; index += 32) {
      const batch = contents.slice(index, index + 32);
      const result = await embedMany({
        model: getEmbeddingModel(),
        values: batch,
        maxRetries: 0,
        abortSignal: AbortSignal.timeout(45_000),
      });

      if (result.embeddings.length !== batch.length) {
        throw new Error("Embedding-Anzahl stimmt nicht.");
      }

      embeddings.push(...result.embeddings);
    }

    return { vectors: embeddings, model: GATEWAY_EMBEDDING_MODEL };
  } catch {
    return {
      vectors: contents.map((content) => localEmbed(content)),
      model: LOCAL_EMBEDDING_MODEL,
    };
  }
}

export async function ingestSource(input: IngestionInput): Promise<void> {
  const db = getUserDb({ id: input.userId, kind: input.userKind });

  const source = await db.source.findFirst({ where: { id: input.sourceId } });
  if (!source) {
    throw new Error("Quelle nicht gefunden.");
  }

  await db.source.update({
    where: { id: source.id },
    data: {
      status: "PROCESSING",
      errorMessage: null,
    },
  });

  try {
    const extracted = await extractSource(input, source);
    const pages = extracted.pages;
    const combined = pages
      ? buildPageStarts(pages)
      : { content: extracted.content, pageStarts: undefined };

    const content = combined.content.split("\u0000").join("").trim();

    if (!content) {
      throw new Error(
        "In dieser Quelle wurde kein lesbarer Text gefunden. Bei gescannten PDFs hilft eine OCR-Version.",
      );
    }

    const chunks = chunkText(content, { pageStarts: combined.pageStarts });
    if (chunks.length === 0) {
      throw new Error("Aus dieser Quelle konnten keine Textabschnitte erstellt werden.");
    }

    const { vectors, model } = await embedChunks(chunks.map((chunk) => chunk.content));

    const extractedTitle = extracted.title?.trim();
    const title =
      (source.kind === "URL" || source.kind === "YOUTUBE") && extractedTitle
        ? extractedTitle
        : source.title;

    await db.chunk.deleteMany({ where: { sourceId: source.id } });

    await db.chunk.createMany({
      data: chunks.map((chunk, index) => ({
        sourceId: source.id,
        notebookId: source.notebookId,
        index,
        content: chunk.content,
        startOffset: chunk.startOffset,
        endOffset: chunk.endOffset,
        page: chunk.page,
        tokenCount: chunk.tokenCount,
        embedding: vectors[index] ?? localEmbed(chunk.content),
        embeddingModel: vectors[index] ? model : LOCAL_EMBEDDING_MODEL,
      })),
    });

    await db.source.update({
      where: { id: source.id },
      data: {
        status: "READY",
        title: truncate(title, 300),
        content,
        wordCount: countWords(content),
        errorMessage: null,
        metadata: {
          ...(extracted.metadata ?? {}),
          chunks: chunks.length,
        },
      },
    });
  } catch (error) {
    await db.source.update({
      where: { id: source.id },
      data: {
        status: "ERROR",
        errorMessage:
          "Die Quelle konnte nicht verarbeitet werden. Bitte prüfe das Format oder versuche es erneut.",
      },
    });
    throw error;
  }
}
