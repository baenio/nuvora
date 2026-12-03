import "server-only";

import { jsonrepair } from "jsonrepair";
import type { z } from "zod";
import { generateTextWithFallback } from "./provider";

function extractCandidate(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstObject = text.indexOf("{");
  const firstArray = text.indexOf("[");
  const startCandidates = [firstObject, firstArray].filter((value) => value >= 0);
  if (startCandidates.length === 0) {
    return text.trim();
  }

  const start = Math.min(...startCandidates);
  const objectEnd = text.lastIndexOf("}");
  const arrayEnd = text.lastIndexOf("]");
  const end = Math.max(objectEnd, arrayEnd);
  return text.slice(start, end + 1).trim();
}

export async function generateJson<T>(
  schema: z.ZodType<T>,
  options: {
    system: string;
    prompt: string;
    maxOutputTokens?: number;
    abortSignal?: AbortSignal;
  },
): Promise<T> {
  const result = await generateTextWithFallback({
    system: options.system,
    prompt: options.prompt,
    maxOutputTokens: options.maxOutputTokens ?? 2500,
    abortSignal: options.abortSignal,
  });

  const candidate = extractCandidate(result.text);

  try {
    const parsed: unknown = JSON.parse(candidate);
    return schema.parse(parsed);
  } catch {
    try {
      const repaired: unknown = JSON.parse(jsonrepair(candidate));
      return schema.parse(repaired);
    } catch {
      throw new Error("Die KI-Antwort konnte nicht als JSON gelesen werden.");
    }
  }
}
