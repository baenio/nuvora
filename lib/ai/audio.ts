import "server-only";

import { put } from "@vercel/blob";
import { generateSpeech } from "ai";
import { z } from "zod";
import type { GeneratedAudioLine, GeneratedAudioScript } from "@/lib/audio-schema";
import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { getErrorMessage, truncate } from "@/lib/utils";
import { buildSourceContext, loadNotebookContext } from "./context";
import { generateJson } from "./json";
import { AUDIO_SCRIPT_PROMPT } from "./prompts";
import { getSpeechFallbackModel, getSpeechModel } from "./provider";

const scriptSchema = z.object({
  title: z.string().trim().min(1).max(140),
  lines: z
    .array(
      z.object({
        speaker: z.enum(["host", "expert"]),
        text: z.string().trim().min(1).max(600),
      }),
    )
    .min(6)
    .max(24),
});

async function synthesizeDialogue(text: string): Promise<Uint8Array> {
  const attempts: Array<ReturnType<typeof getSpeechModel>> = [
    getSpeechModel(),
    getSpeechFallbackModel(),
  ];

  let lastError: unknown = null;

  for (const model of attempts) {
    try {
      const result = await generateSpeech({
        model,
        text: truncate(text, 3_800),
        voice: "alloy",
        outputFormat: "mp3",
        maxRetries: 0,
      });
      return result.audio.uint8Array;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Die Sprachausgabe ist fehlgeschlagen.");
}

export async function generateAudioOverview(user: SessionUser, notebookId: string) {
  const context = await loadNotebookContext(user, notebookId);
  const sourceContext = buildSourceContext(context.sources, {
    perSourceChars: 6_000,
    totalChars: 30_000,
  });
  const db = getUserDb(user);

  const audio = await db.audioOverview.create({
    data: {
      notebookId,
      title: "Audio-Übersicht",
      status: "GENERATING",
    },
  });

  try {
    const generated = await generateJson(scriptSchema, {
      system:
        "Du schreibst deutschsprachige Podcast-Dialoge. Antworte ausschließlich mit gültigem JSON.",
      prompt: `${AUDIO_SCRIPT_PROMPT}

Notebook: ${context.notebook.title}

Quellen:
${sourceContext}`,
      maxOutputTokens: 6_000,
    });

    const title = truncate(generated.title, 140);
    const lines: GeneratedAudioLine[] = generated.lines.slice(0, 18).map((line) => ({
      speaker: line.speaker,
      text: line.text,
    }));

    let audioUrl: string | undefined;
    try {
      const dialogue = [
        title,
        ...lines.map(
          (line) => `${line.speaker === "host" ? "Moderation" : "Experte"}: ${line.text}`,
        ),
      ].join("\n\n");
      const audioBytes = await synthesizeDialogue(dialogue);
      const blob = await put(
        `audio/${user.id}/${notebookId}/${audio.id}/overview.mp3`,
        Buffer.from(audioBytes),
        {
          access: "private",
          addRandomSuffix: true,
          contentType: "audio/mpeg",
        },
      );
      audioUrl = blob.url;
    } catch (speechError) {
      console.error("Audio speech generation failed", getErrorMessage(speechError));
    }

    const script: GeneratedAudioScript = {
      title,
      lines,
      ...(audioUrl ? { audioUrl } : {}),
    };

    return db.audioOverview.update({
      where: { id: audio.id },
      data: {
        title,
        status: "READY",
        script,
        error: null,
      },
    });
  } catch (error) {
    await db.audioOverview.update({
      where: { id: audio.id },
      data: {
        status: "ERROR",
        error: "Die Audio-Übersicht konnte nicht erstellt werden. Bitte versuche es erneut.",
      },
    });
    throw error;
  }
}
