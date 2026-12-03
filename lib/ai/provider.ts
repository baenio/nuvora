import "server-only";

import { randomUUID } from "node:crypto";
import { gateway } from "@ai-sdk/gateway";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
  type EmbeddingModel,
  embed,
  generateText,
  type LanguageModel,
  type ModelMessage,
  type SpeechModel,
  streamText,
  type TranscriptionModel,
} from "ai";
import {
  GATEWAY_EMBEDDING_MODEL,
  GATEWAY_PRIMARY_MODEL,
  GATEWAY_SPEECH_FALLBACK_MODEL,
  GATEWAY_SPEECH_MODEL,
  GATEWAY_TRANSCRIPTION_MODEL,
  OPENCODE_BASE_URL_FALLBACK,
  OPENCODE_MODEL_FALLBACK,
} from "@/lib/constants";
import { getServerEnv, hasOpenCodeFallback } from "@/lib/env";

export function getPrimaryModel(): LanguageModel {
  return gateway(GATEWAY_PRIMARY_MODEL);
}

export function getFallbackModel(): LanguageModel {
  const env = getServerEnv();
  const provider = createOpenAICompatible({
    name: "opencode-go",
    baseURL: env.OPENCODE_BASE_URL ?? OPENCODE_BASE_URL_FALLBACK,
    apiKey: env.OPENCODE_API_KEY,
    headers: {
      "x-opencode-session": randomUUID(),
    },
  });

  return provider(env.OPENCODE_MODEL ?? OPENCODE_MODEL_FALLBACK);
}

export function getEmbeddingModel(): EmbeddingModel {
  return gateway.embedding(GATEWAY_EMBEDDING_MODEL);
}

export function getSpeechModel(): SpeechModel {
  return gateway.speech(GATEWAY_SPEECH_MODEL);
}

export function getSpeechFallbackModel(): SpeechModel {
  return gateway.speech(GATEWAY_SPEECH_FALLBACK_MODEL);
}

export function getTranscriptionModel(): TranscriptionModel {
  return gateway.transcription(GATEWAY_TRANSCRIPTION_MODEL);
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  if ("name" in error && error.name === "AbortError") {
    return true;
  }

  if ("code" in error && error.code === "ABORT_ERR") {
    return true;
  }

  return false;
}

function errorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  if ("statusCode" in error && typeof error.statusCode === "number") {
    return error.statusCode;
  }

  if ("status" in error && typeof error.status === "number") {
    return error.status;
  }

  if ("cause" in error && error.cause) {
    return errorStatus(error.cause);
  }

  return null;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name} ${error.message} ${String(error.cause ?? "")}`.toLowerCase();
  }
  if (typeof error === "string") {
    return error.toLowerCase();
  }
  return "";
}

export function isFallbackEligible(error: unknown): boolean {
  if (isAbortError(error)) {
    return false;
  }

  const status = errorStatus(error);
  if (status === 429 || status === 402 || status === 403 || (status !== null && status >= 500)) {
    return true;
  }

  const message = errorMessage(error);
  return (
    message.includes("quota") ||
    message.includes("rate limit") ||
    message.includes("free tier") ||
    message.includes("insufficient") ||
    message.includes("credit") ||
    message.includes("too many requests") ||
    message.includes("overloaded")
  );
}

type TextGenerationOptions = {
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
};

type EmbeddingOptions = Omit<Parameters<typeof embed>[0], "model">;

function generateArgs(model: LanguageModel, options: TextGenerationOptions) {
  const common = {
    model,
    system: options.system,
    maxOutputTokens: options.maxOutputTokens,
    abortSignal: options.abortSignal,
    maxRetries: 0,
  };

  return options.messages
    ? generateText({ ...common, messages: options.messages })
    : generateText({ ...common, prompt: options.prompt ?? "" });
}

function streamArgs(model: LanguageModel, options: TextGenerationOptions) {
  const common = {
    model,
    system: options.system,
    maxOutputTokens: options.maxOutputTokens,
    abortSignal: options.abortSignal,
    maxRetries: 0,
  };

  return options.messages
    ? streamText({ ...common, messages: options.messages })
    : streamText({ ...common, prompt: options.prompt ?? "" });
}

export async function generateTextWithFallback(
  options: TextGenerationOptions,
): Promise<Awaited<ReturnType<typeof generateArgs>>> {
  try {
    const primary = await generateArgs(getPrimaryModel(), options);

    if (primary.text.trim().length > 0) {
      return primary;
    }
  } catch (error) {
    if (!isFallbackEligible(error)) {
      throw error;
    }
  }

  if (!hasOpenCodeFallback()) {
    throw new Error("Das KI-Gateway-Kontingent ist erschöpft und kein Fallback ist konfiguriert.");
  }

  return generateArgs(getFallbackModel(), options);
}

export async function* streamTextWithFallback(
  options: TextGenerationOptions,
): AsyncGenerator<string, void, unknown> {
  let emitted = false;

  try {
    const primary = streamArgs(getPrimaryModel(), options);

    for await (const part of primary.fullStream) {
      if (part.type === "text-delta") {
        emitted = true;
        yield part.text;
      } else if (part.type === "error") {
        throw part.error;
      }
    }

    if (emitted) {
      return;
    }
  } catch (error) {
    if (emitted || isAbortError(error)) {
      throw error;
    }
  }

  if (!hasOpenCodeFallback()) {
    throw new Error("Das KI-Gateway-Kontingent ist erschöpft und kein Fallback ist konfiguriert.");
  }

  const fallback = streamArgs(getFallbackModel(), options);

  for await (const part of fallback.fullStream) {
    if (part.type === "text-delta") {
      yield part.text;
    } else if (part.type === "error") {
      throw part.error;
    }
  }
}

export async function embedWithFallback(options: EmbeddingOptions): Promise<number[] | null> {
  try {
    const result = await embed({
      ...options,
      model: getEmbeddingModel(),
      maxRetries: 0,
    });
    return result.embedding;
  } catch (error) {
    if (isAbortError(error)) {
      return null;
    }
    return null;
  }
}
