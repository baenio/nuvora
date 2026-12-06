import "server-only";

import { experimental_startVideo } from "ai";
import type { ArtifactKind, ArtifactOptions } from "@/lib/artifacts";
import {
  ARTIFACT_LABELS,
  audioOverviewSchema,
  flashcardsSchema,
  infographicSchema,
  quizSchema,
  slideDeckSchema,
  videoOverviewSchema,
} from "@/lib/artifacts";
import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { mindMapDataSchema } from "@/lib/mindmap-schema";
import { getErrorMessage, truncate } from "@/lib/utils";
import type { VideoJob } from "@/lib/video-job";
import { loadArtifactContext } from "./artifact-context";
import { generateJson } from "./json";
import { generateTextWithModel, getModelById, getVideoModelById } from "./provider";
import { mergeWavAudio, synthesizeSpeech, uploadSpeech } from "./speech";

const SYSTEM_PROMPT =
  "Du bist Nuvora und erstellst deutschsprachige Lern- und Arbeitsmaterialien ausschließlich aus den bereitgestellten Quellen und Notizen. Erfinde keine Fakten. Antworte nur auf Deutsch.";

function optionsPrompt(options: ArtifactOptions): string {
  const lines: string[] = [];
  if (options.focus) {
    lines.push(`Fokus: ${options.focus}`);
  }
  if (options.length) {
    const lengthLabel = {
      short: "kurz",
      standard: "ausgewogen",
      long: "ausführlich",
    }[options.length];
    lines.push(`Länge: ${lengthLabel}`);
  }
  if (options.format) {
    lines.push(`Format: ${options.format}`);
  }
  if (options.count) {
    lines.push(`Anzahl: ${options.count}`);
  }
  if (options.difficulty) {
    lines.push(`Schwierigkeit: ${options.difficulty}`);
  }
  if (options.style) {
    lines.push(`Stil: ${options.style}`);
  }
  return lines.length > 0 ? `\n\nZusätzliche Vorgaben:\n- ${lines.join("\n- ")}` : "";
}

function videoPromptFor(notebookTitle: string, context: string, options: ArtifactOptions): string {
  const focus = options.focus ? `Focus: ${options.focus}. ` : "";
  const style = options.style ? `Visual style: ${options.style}. ` : "Visual style: cinematic. ";
  return [
    "Create a polished, engaging vertical 9:16 short video for social media.",
    `Topic: ${notebookTitle}. ${focus}${style}`,
    "Turn the source material below into a coherent sequence of vivid, natural-motion scenes.",
    "Use soft cinematic lighting, clean compositions, and smooth camera movement.",
    "If audio is enabled, include a clear German voice-over that explains the topic.",
    "Do not render text, subtitles, captions, logos, or watermarks anywhere in the frame.",
    "",
    "Source material:",
    truncate(context, 2_200),
  ].join("\n");
}

function videoFallbackMessage(error: string | null): string {
  if (error && /minimum balance|insufficient_funds|\$10/i.test(error)) {
    return "Für KI-Videos ist ein AI-Gateway-Guthaben von mindestens 10 $ erforderlich.";
  }
  return "Das KI-Video-Modell war nicht verfügbar.";
}

function cleanDialogueText(text: string): string {
  return text.replace(/^\s*(Moderation|Moderator|Host|Experte?|Expert)\s*:\s*/i, "").trim();
}

function videoDuration(options: ArtifactOptions): number {
  if (options.length === "short") {
    return 4;
  }
  if (options.length === "long") {
    return 12;
  }
  return 8;
}

function promptFor(
  kind: ArtifactKind,
  notebookTitle: string,
  context: string,
  options: ArtifactOptions,
): string {
  const base = `Notebook: ${notebookTitle}\n\nQuellen und Notizen:\n${context}${optionsPrompt(options)}`;

  switch (kind) {
    case "REPORT":
      return `Erstelle einen strukturierten deutschen Bericht. Gliederung: Ausgangslage, zentrale Erkenntnisse, Details, offene Fragen und Fazit. Verwende sauberes Markdown.\n\n${base}`;
    case "SLIDE_DECK":
      return `Erstelle einen Foliensatz. Antworte ausschließlich mit JSON im Format {"title":"...","slides":[{"title":"...","bullets":["..."]}]} mit 4 bis 10 Folien und 2 bis 5 kurzen Stichpunkten pro Folie.\n\n${base}`;
    case "VIDEO_OVERVIEW":
      return `Erstelle eine Video-Übersicht. Antworte ausschließlich mit JSON im Format {"title":"...","narration":"...","slides":[{"title":"...","bullets":["..."]}]}. Die Erzählung ist ein zusammenhängender deutscher Sprechtext von 35 bis 60 Sekunden. Nutze 3 bis 5 Folien.\n\n${base}`;
    case "MIND_MAP":
      return `Erstelle eine Mindmap. Antworte ausschließlich mit JSON im Format {"title":"...","nodes":[{"id":"n1","label":"...","parentId":null}],"edges":[{"from":"n1","to":"n2"}]}. Maximal 18 Knoten, kurze deutsche Begriffe.\n\n${base}`;
    case "FLASHCARDS":
      return `Erstelle Lernkarten. Antworte ausschließlich mit JSON im Format {"title":"...","cards":[{"front":"Frage","back":"Antwort"}]} mit 8 bis 16 Karten.\n\n${base}`;
    case "QUIZ":
      return `Erstelle ein Multiple-Choice-Quiz. Antworte ausschließlich mit JSON im Format {"title":"...","questions":[{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"..."}]} mit 5 bis 10 Fragen und genau vier Antwortoptionen.\n\n${base}`;
    case "INFOGRAPHIC":
      return `Erstelle die Inhalte für eine Infografik. Antworte ausschließlich mit JSON im Format {"title":"...","subtitle":"...","stats":[{"value":"...","label":"..."}],"sections":[{"heading":"...","text":"..."}]} mit 2 bis 5 Kennzahlen und 2 bis 5 Abschnitten.\n\n${base}`;
    case "AUDIO_OVERVIEW":
      return `Schreibe ein deutsches Podcast-Skript mit zwei Sprecherrollen "host" und "expert". Antworte ausschließlich mit JSON im Format {"title":"...","lines":[{"speaker":"host","text":"..."}]} mit genau 4 Sprechzeilen, die sich abwechseln. Jede Zeile ist ein ausführlicher Gesprächsbeitrag mit 70 bis 140 Wörtern. Schreibe nur den gesprochenen Text, niemals Sprecherrollen oder Namen in den Text. Keine Regieanweisungen.\n\n${base}`;
  }
}

export async function generateArtifact(input: {
  artifactId: string;
  user: SessionUser;
  notebookId: string;
  kind: ArtifactKind;
  sourceIds: string[];
  noteIds: string[];
  options: ArtifactOptions;
  model: string;
  speechModel: string;
  videoModel: string;
  hostVoice: string;
  expertVoice: string;
}): Promise<void> {
  const db = getUserDb(input.user);

  try {
    const context = await loadArtifactContext(
      input.user,
      input.notebookId,
      input.sourceIds,
      input.noteIds,
    );
    const model = getModelById(input.model);

    let videoStartError: string | null = null;
    if (input.kind === "VIDEO_OVERVIEW") {
      const videoPrompt = videoPromptFor(context.notebookTitle, context.context, input.options);
      try {
        const started = await experimental_startVideo({
          model: getVideoModelById(input.videoModel),
          prompt: videoPrompt,
          aspectRatio: "9:16",
          duration: videoDuration(input.options),
          generateAudio: true,
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(4_000),
        });
        await db.studioOutput.update({
          where: { id: input.artifactId },
          data: {
            status: "GENERATING",
            title: truncate(`Kurzvideo: ${context.notebookTitle}`, 140),
            content: videoPrompt,
            data: JSON.stringify({
              videoOperation: started.operation,
              videoModel: input.videoModel,
              prompt: videoPrompt,
            } satisfies VideoJob),
            mediaUrl: null,
            mimeType: null,
            error: null,
          },
        });
        return;
      } catch (error) {
        videoStartError = getErrorMessage(error);
        console.warn("Gateway video generation unavailable, using MP4 fallback", videoStartError);
      }
    }

    const abortSignal = AbortSignal.timeout(55_000);
    const prompt = promptFor(input.kind, context.notebookTitle, context.context, input.options);

    let title: string = ARTIFACT_LABELS[input.kind];
    let content = "";
    let data: Record<string, unknown> | null = null;
    let mediaUrl: string | null = null;
    let mimeType: string | null = null;

    if (input.kind === "REPORT") {
      const result = await generateTextWithModel(model, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 6_000,
        abortSignal,
      });
      content = result.text.trim();
      title = `Bericht: ${truncate(context.notebookTitle, 90)}`;
    } else if (input.kind === "SLIDE_DECK") {
      const deck = await generateJson(slideDeckSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 5_000,
        model,
        abortSignal,
      });
      title = deck.title;
      data = deck;
    } else if (input.kind === "VIDEO_OVERVIEW") {
      const video = await generateJson(videoOverviewSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 5_500,
        model,
        abortSignal,
      });
      const audio = await synthesizeSpeech(video.narration, abortSignal, input.speechModel);
      mediaUrl = await uploadSpeech(
        `artifacts/${input.user.id}/${input.notebookId}/${input.artifactId}.mp3`,
        audio,
      );
      title = video.title;
      content = video.narration;
      data = {
        ...video,
        videoFallback: true,
        videoFallbackReason: videoFallbackMessage(videoStartError),
      };
      mimeType = "audio/mpeg";
    } else if (input.kind === "MIND_MAP") {
      const map = await generateJson(mindMapDataSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 4_000,
        model,
        abortSignal,
      });
      title = map.title;
      data = map;
    } else if (input.kind === "FLASHCARDS") {
      const cards = await generateJson(flashcardsSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 4_500,
        model,
        abortSignal,
      });
      title = cards.title;
      data = cards;
    } else if (input.kind === "QUIZ") {
      const quiz = await generateJson(quizSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 4_500,
        model,
        abortSignal,
      });
      title = quiz.title;
      data = quiz;
    } else if (input.kind === "INFOGRAPHIC") {
      const infographic = await generateJson(infographicSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 4_500,
        model,
        abortSignal,
      });
      title = infographic.title;
      data = infographic;
    } else if (input.kind === "AUDIO_OVERVIEW") {
      const script = await generateJson(audioOverviewSchema, {
        system: SYSTEM_PROMPT,
        prompt,
        maxOutputTokens: 4_500,
        model,
        abortSignal,
      });
      const lines = script.lines.slice(0, 4).map((line) => ({
        ...line,
        text: cleanDialogueText(line.text) || line.text,
      }));
      const segments: Uint8Array[] = [];
      for (const line of lines) {
        const audio = await synthesizeSpeech(
          line.text,
          abortSignal,
          "openai/tts-1",
          line.speaker === "host" ? input.hostVoice : input.expertVoice,
          "wav",
        );
        segments.push(audio);
      }
      const audio = mergeWavAudio(segments);
      mediaUrl = await uploadSpeech(
        `artifacts/${input.user.id}/${input.notebookId}/${input.artifactId}.wav`,
        audio,
        "audio/wav",
      );
      title = script.title;
      content = lines.map((line) => line.text).join("\n\n");
      data = { ...script, lines };
      mimeType = "audio/wav";
    }

    if (!title.trim()) {
      title = ARTIFACT_LABELS[input.kind];
    }

    await db.studioOutput.update({
      where: { id: input.artifactId },
      data: {
        status: "READY",
        title: truncate(title, 140),
        content,
        data: data ? JSON.stringify(data) : null,
        mediaUrl,
        mimeType,
        error: null,
      },
    });
  } catch (error) {
    console.error("Artifact generation failed", getErrorMessage(error));
    await db.studioOutput.update({
      where: { id: input.artifactId },
      data: {
        status: "ERROR",
        error: "Die Ausgabe konnte nicht erstellt werden. Bitte versuche es erneut.",
      },
    });
  }
}
