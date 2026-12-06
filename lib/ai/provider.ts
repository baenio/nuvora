import "server-only";

import { gateway } from "@ai-sdk/gateway";
import {
  type EmbeddingModel,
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
} from "@/lib/constants";

export function getPrimaryModel(): LanguageModel {
  return gateway(GATEWAY_PRIMARY_MODEL);
}

export function getArtifactModel(): LanguageModel {
  return gateway("google/gemini-2.5-flash");
}

export function getModelById(modelId: string): LanguageModel {
  return gateway(modelId);
}

export function getSpeechModelById(modelId?: string): SpeechModel {
  return gateway.speech(modelId ?? GATEWAY_SPEECH_MODEL);
}

export function getTranscriptionModelById(modelId?: string): TranscriptionModel {
  return gateway.transcription(modelId ?? GATEWAY_TRANSCRIPTION_MODEL);
}

export function getVideoModelById(modelId: string) {
  return gateway.video(modelId);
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

type TextGenerationOptions = {
  system?: string;
  prompt?: string;
  messages?: ModelMessage[];
  maxOutputTokens?: number;
  temperature?: number;
  abortSignal?: AbortSignal;
};

function generateArgs(model: LanguageModel, options: TextGenerationOptions) {
  const common = {
    model,
    system: options.system,
    maxOutputTokens: options.maxOutputTokens,
    temperature: options.temperature,
    abortSignal: options.abortSignal,
    maxRetries: 1,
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
    temperature: options.temperature,
    abortSignal: options.abortSignal,
    maxRetries: 0,
  };

  return options.messages
    ? streamText({ ...common, messages: options.messages })
    : streamText({ ...common, prompt: options.prompt ?? "" });
}

export async function generateTextWithGateway(
  options: TextGenerationOptions,
): Promise<Awaited<ReturnType<typeof generateArgs>>> {
  return generateArgs(getPrimaryModel(), options);
}

export async function generateTextWithModel(
  model: LanguageModel,
  options: TextGenerationOptions,
): Promise<Awaited<ReturnType<typeof generateArgs>>> {
  return generateArgs(model, options);
}

export async function* streamTextWithGateway(
  options: TextGenerationOptions,
): AsyncGenerator<string, void, unknown> {
  yield* streamTextWithModel(getPrimaryModel(), options);
}

export async function* streamTextWithModel(
  model: LanguageModel,
  options: TextGenerationOptions,
): AsyncGenerator<string, void, unknown> {
  const result = streamArgs(model, options);

  for await (const part of result.fullStream) {
    if (part.type === "text-delta") {
      yield part.text;
    } else if (part.type === "error") {
      throw part.error;
    }
  }
}
