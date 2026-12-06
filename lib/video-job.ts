import type { JSONValue } from "ai";

export type VideoJob = {
  videoOperation: JSONValue;
  videoModel: string;
  prompt: string;
  videoFallback?: boolean;
  videoFallbackReason?: string;
};

export function parseVideoJob(raw: string | null): VideoJob | null {
  if (!raw) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === "object" &&
      "videoOperation" in value &&
      "videoModel" in value &&
      typeof value.videoModel === "string"
    ) {
      return value as VideoJob;
    }
  } catch {
    return null;
  }
  return null;
}
