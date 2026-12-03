import "server-only";

import { embed } from "ai";
import { getEmbeddingModel } from "@/lib/ai/provider";
import {
  GATEWAY_EMBEDDING_MODEL,
  LOCAL_EMBEDDING_MODEL,
  RETRIEVAL_LIMIT,
  RETRIEVAL_MAX_PER_SOURCE,
} from "@/lib/constants";
import type { getUserDb } from "@/lib/db";
import { cosineSimilarity, lexicalScore, localEmbed, tokenize } from "@/lib/embeddings";
import { truncate } from "@/lib/utils";

type UserDb = ReturnType<typeof getUserDb>;

export type RetrievedChunk = {
  chunkId: string;
  sourceId: string;
  sourceTitle: string;
  content: string;
  quote: string;
  page: number | null;
  marker: number;
  score: number;
};

function buildQuote(content: string, query: string): string {
  const queryTokens = tokenize(query).slice(0, 6);
  const lower = content.toLowerCase();
  let index = -1;

  for (const token of queryTokens) {
    const found = lower.indexOf(token);
    if (found >= 0 && (index < 0 || found < index)) {
      index = found;
    }
  }

  if (index < 0) {
    return truncate(content.trim(), 300);
  }

  const start = Math.max(0, index - 110);
  return truncate(content.slice(start, start + 320).trim(), 320);
}

async function gatewayQueryEmbedding(query: string): Promise<number[] | null> {
  try {
    const result = await embed({
      model: getEmbeddingModel(),
      value: query,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(8_000),
    });
    return result.embedding;
  } catch {
    return null;
  }
}

export async function retrieveChunks(
  db: UserDb,
  options: {
    notebookId: string;
    query: string;
    sourceIds?: string[];
    limit?: number;
  },
): Promise<RetrievedChunk[]> {
  const sourceIds = options.sourceIds?.filter((id) => id.length > 0) ?? [];
  const hasExplicitSelection = options.sourceIds !== undefined;

  if (hasExplicitSelection && sourceIds.length === 0) {
    return [];
  }

  const chunks = await db.chunk.findMany({
    where: {
      notebookId: options.notebookId,
      ...(sourceIds.length > 0 ? { sourceId: { in: sourceIds } } : {}),
    },
    include: {
      source: { select: { title: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 3_000,
  });

  if (chunks.length === 0) {
    return [];
  }

  const localQueryVector = localEmbed(options.query);
  const gatewayVector = await gatewayQueryEmbedding(options.query);

  const scored = chunks
    .map((chunk) => {
      const vector = Array.isArray(chunk.embedding) ? chunk.embedding : [];
      const queryVector =
        chunk.embeddingModel === GATEWAY_EMBEDDING_MODEL && gatewayVector
          ? gatewayVector
          : localQueryVector;

      const semantic =
        chunk.embeddingModel === GATEWAY_EMBEDDING_MODEL && !gatewayVector
          ? 0
          : cosineSimilarity(queryVector, vector);
      const lexical = lexicalScore(options.query, chunk.content);
      const score = semantic * 0.68 + lexical * 0.32;

      return {
        chunkId: chunk.id,
        sourceId: chunk.sourceId,
        sourceTitle: chunk.source.title,
        content: chunk.content,
        quote: buildQuote(chunk.content, options.query),
        page: chunk.page,
        score,
      };
    })
    .filter((chunk) => Number.isFinite(chunk.score))
    .sort((left, right) => right.score - left.score);

  const limit = options.limit ?? RETRIEVAL_LIMIT;
  const perSource = new Map<string, number>();
  const selected: RetrievedChunk[] = [];

  for (const chunk of scored) {
    if (selected.length >= limit) {
      break;
    }
    const count = perSource.get(chunk.sourceId) ?? 0;
    if (count >= RETRIEVAL_MAX_PER_SOURCE) {
      continue;
    }
    perSource.set(chunk.sourceId, count + 1);
    selected.push({
      ...chunk,
      marker: selected.length + 1,
      score: Number(chunk.score.toFixed(4)),
    });
  }

  if (selected.length === 0) {
    return scored.slice(0, limit).map((chunk, index) => ({
      ...chunk,
      marker: index + 1,
      score: Number(chunk.score.toFixed(4)),
    }));
  }

  return selected;
}

export function localEmbeddingModelName(): string {
  return LOCAL_EMBEDDING_MODEL;
}
