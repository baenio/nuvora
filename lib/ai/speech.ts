import "server-only";

import { put } from "@vercel/blob";
import { generateSpeech } from "ai";
import { truncate } from "@/lib/utils";
import { getSpeechFallbackModel, getSpeechModelById } from "./provider";

export async function synthesizeSpeech(
  text: string,
  abortSignal?: AbortSignal,
  modelId?: string,
): Promise<Uint8Array> {
  const attempts = [getSpeechModelById(modelId), getSpeechFallbackModel()];
  let lastError: unknown = null;

  for (const model of attempts) {
    try {
      const result = await generateSpeech({
        model,
        text: truncate(text, 3_800),
        voice: "alloy",
        outputFormat: "mp3",
        maxRetries: 0,
        abortSignal,
      });
      return result.audio.uint8Array;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Die Sprachausgabe ist fehlgeschlagen.");
}

export async function uploadSpeech(pathname: string, audio: Uint8Array): Promise<string> {
  const blob = await put(pathname, Buffer.from(audio), {
    access: "private",
    addRandomSuffix: true,
    contentType: "audio/mpeg",
  });
  return blob.url;
}
