import { CHUNK_OVERLAP_CHARS, CHUNK_TARGET_CHARS } from "./constants";

export type PageStart = {
  page: number;
  offset: number;
};

export type TextChunk = {
  content: string;
  startOffset: number;
  endOffset: number;
  page: number | null;
  tokenCount: number;
};

function findPage(offset: number, pageStarts: PageStart[] | undefined): number | null {
  if (!pageStarts || pageStarts.length === 0) {
    return null;
  }

  let page: number | null = null;
  for (const entry of pageStarts) {
    if (entry.offset <= offset) {
      page = entry.page;
    } else {
      break;
    }
  }

  return page;
}

function boundaryScore(text: string, index: number): number {
  const pair = text.slice(index, index + 2);
  if (pair === "\n\n") {
    return 4;
  }
  if (pair === ". " || pair === "! " || pair === "? ") {
    return 3;
  }
  if (pair === ".\n" || pair === "!\n" || pair === "?\n") {
    return 2;
  }
  if (pair === "\n") {
    return 1;
  }
  return 0;
}

function findBreak(text: string, start: number, end: number): number {
  const minimum = start + Math.floor((end - start) * 0.55);
  let bestIndex = -1;
  let bestScore = 0;

  for (let index = end; index >= minimum; index -= 1) {
    const score = boundaryScore(text, index);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index + (text.slice(index, index + 2) === "\n\n" ? 2 : 1);
    }
    if (score === 4) {
      break;
    }
  }

  return bestIndex > start ? bestIndex : end;
}

export function chunkText(rawText: string, options?: { pageStarts?: PageStart[] }): TextChunk[] {
  const text = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (text.trim().length === 0) {
    return [];
  }

  const chunks: TextChunk[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const hardEnd = Math.min(cursor + CHUNK_TARGET_CHARS, text.length);
    const end = hardEnd >= text.length ? text.length : findBreak(text, cursor, hardEnd);

    const rawSlice = text.slice(cursor, end);
    const leading = rawSlice.length - rawSlice.trimStart().length;
    const startOffset = cursor + leading;
    const content = rawSlice.trim();

    if (content.length > 0) {
      chunks.push({
        content,
        startOffset,
        endOffset: startOffset + content.length,
        page: findPage(startOffset, options?.pageStarts),
        tokenCount: Math.max(1, Math.ceil(content.length / 4)),
      });
    }

    if (end >= text.length) {
      break;
    }

    const nextCursor = Math.max(cursor + 1, end - CHUNK_OVERLAP_CHARS);
    cursor = nextCursor;
  }

  return chunks;
}

export function countWords(text: string): number {
  return (text.trim().match(/[\p{L}\p{N}]+/gu) ?? []).length;
}
