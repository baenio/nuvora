import "server-only";

import type { LanguageModel } from "ai";
import { jsonrepair } from "jsonrepair";
import type { z } from "zod";
import { generateTextWithGateway, generateTextWithModel } from "./provider";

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

function parseJson<T>(schema: z.ZodType<T>, text: string): T | null {
  const candidate = extractCandidate(text);
  try {
    return schema.parse(JSON.parse(candidate));
  } catch {
    try {
      return schema.parse(JSON.parse(jsonrepair(candidate)));
    } catch {
      return null;
    }
  }
}

export async function generateJson<T>(
  schema: z.ZodType<T>,
  options: {
    system: string;
    prompt: string;
    maxOutputTokens?: number;
    abortSignal?: AbortSignal;
    model?: LanguageModel;
  },
): Promise<T> {
  const maxOutputTokens = Math.max(options.maxOutputTokens ?? 6_000, 6_000);
  const firstRequest = {
    system: options.system,
    prompt: options.prompt,
    maxOutputTokens,
    abortSignal: options.abortSignal,
  };
  const first = options.model
    ? await generateTextWithModel(options.model, firstRequest)
    : await generateTextWithGateway(firstRequest);

  const firstParsed = parseJson(schema, first.text);
  if (firstParsed !== null) {
    return firstParsed;
  }

  const retryRequest = {
    system: options.system,
    prompt: `${options.prompt}\n\nWichtig: Die vorherige Antwort war kein gültiges JSON. Antworte jetzt ausschließlich mit kompaktem, gültigem JSON. Keine Markdown-Codeblöcke, keine Erklärungen.`,
    maxOutputTokens,
    temperature: 0.1,
    abortSignal: options.abortSignal,
  };
  const retry = options.model
    ? await generateTextWithModel(options.model, retryRequest)
    : await generateTextWithGateway(retryRequest);

  const retryParsed = parseJson(schema, retry.text);
  if (retryParsed !== null) {
    return retryParsed;
  }

  console.error("JSON generation failed after retry.");
  throw new Error("Die KI-Antwort konnte nicht als JSON gelesen werden.");
}
