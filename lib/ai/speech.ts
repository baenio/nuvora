import "server-only";

import { generateSpeech } from "ai";
import { putStorageObject } from "@/lib/storage";
import { truncate } from "@/lib/utils";
import { getSpeechFallbackModel, getSpeechModelById } from "./provider";

export async function synthesizeSpeech(
  text: string,
  abortSignal?: AbortSignal,
  modelId?: string,
  voice = "alloy",
  format: "mp3" | "wav" = "mp3",
): Promise<Uint8Array> {
  const attempts = [getSpeechModelById(modelId), getSpeechFallbackModel()];
  let lastError: unknown = null;

  for (const [index, model] of attempts.entries()) {
    try {
      const result = await generateSpeech({
        model,
        text: truncate(text, 3_800),
        voice: index === 0 ? voice : "alloy",
        outputFormat: format,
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

type WavSegment = {
  format: Uint8Array;
  data: Uint8Array;
};

function parseWav(bytes: Uint8Array): WavSegment {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" ||
    String.fromCharCode(...bytes.subarray(8, 12)) !== "WAVE"
  ) {
    throw new Error("Die Sprachausgabe hat kein gültiges WAV-Format.");
  }

  let format: Uint8Array | null = null;
  let data: Uint8Array | null = null;
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const declaredSize = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const available = bytes.length - start;
    const chunkSize =
      declaredSize === 0xffffffff || declaredSize > available ? available : declaredSize;
    const end = start + chunkSize;
    if (chunkId === "fmt ") {
      format = bytes.slice(start, end);
    } else if (chunkId === "data") {
      data = bytes.slice(start, end);
    }
    if (chunkId === "data" || end <= offset) {
      break;
    }
    offset = end + (chunkSize % 2);
  }

  if (!format || !data) {
    throw new Error("Die Sprachausgabe enthält keine WAV-Audiodaten.");
  }

  return { format, data };
}

export function mergeWavAudio(segments: Uint8Array[]): Uint8Array {
  const parsed = segments.map(parseWav);
  const first = parsed[0];
  if (!first) {
    throw new Error("Es wurden keine Sprachsegmente erzeugt.");
  }

  const firstView = new DataView(
    first.format.buffer,
    first.format.byteOffset,
    first.format.byteLength,
  );
  const audioFormat = firstView.getUint16(0, true);
  const channels = firstView.getUint16(2, true);
  const sampleRate = firstView.getUint32(4, true);
  const bitsPerSample = firstView.getUint16(14, true);
  if (audioFormat !== 1 || (bitsPerSample !== 8 && bitsPerSample !== 16)) {
    throw new Error("Die Sprachausgabe verwendet ein nicht unterstütztes WAV-Format.");
  }

  for (const segment of parsed.slice(1)) {
    const view = new DataView(
      segment.format.buffer,
      segment.format.byteOffset,
      segment.format.byteLength,
    );
    if (
      view.getUint16(0, true) !== audioFormat ||
      view.getUint16(2, true) !== channels ||
      view.getUint32(4, true) !== sampleRate ||
      view.getUint16(14, true) !== bitsPerSample
    ) {
      throw new Error("Die Sprachsegmente haben unterschiedliche Audioformate.");
    }
  }

  const dataLength = parsed.reduce((sum, segment) => sum + segment.data.length, 0);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = new Uint8Array(44);
  const headerView = new DataView(header.buffer);
  header.set(new TextEncoder().encode("RIFF"), 0);
  headerView.setUint32(4, 36 + dataLength, true);
  header.set(new TextEncoder().encode("WAVE"), 8);
  header.set(new TextEncoder().encode("fmt "), 12);
  headerView.setUint32(16, 16, true);
  headerView.setUint16(20, audioFormat, true);
  headerView.setUint16(22, channels, true);
  headerView.setUint32(24, sampleRate, true);
  headerView.setUint32(28, sampleRate * blockAlign, true);
  headerView.setUint16(32, blockAlign, true);
  headerView.setUint16(34, bitsPerSample, true);
  header.set(new TextEncoder().encode("data"), 36);
  headerView.setUint32(40, dataLength, true);

  const output = new Uint8Array(header.length + dataLength);
  output.set(header, 0);
  let offset = header.length;
  for (const segment of parsed) {
    output.set(segment.data, offset);
    offset += segment.data.length;
  }
  return output;
}

export async function uploadSpeech(
  pathname: string,
  audio: Uint8Array,
  contentType = "audio/mpeg",
): Promise<string> {
  return putStorageObject(pathname, Buffer.from(audio), contentType);
}
