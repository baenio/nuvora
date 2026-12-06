import "server-only";

import { z } from "zod";
import { ARTIFACT_LABELS, type ArtifactKind } from "@/lib/artifacts";
import type { SessionUser } from "@/lib/auth/session";
import { truncate } from "@/lib/utils";
import { loadArtifactContext } from "./artifact-context";
import { generateJson } from "./json";
import { getModelById } from "./provider";

const suggestionsSchema = z.object({
  suggestions: z.array(z.string().trim().min(3).max(140)).length(3),
});

const KIND_HINTS: Record<ArtifactKind, string> = {
  AUDIO_OVERVIEW: "ein gesprochener Dialog zwischen Moderation und Experte",
  SLIDE_DECK: "ein präsentationsfertiger Foliensatz",
  VIDEO_OVERVIEW: "ein kurzes vertikales Video",
  MIND_MAP: "eine visuelle Mindmap",
  REPORT: "ein strukturierter Bericht",
  FLASHCARDS: "Lernkarten zum aktiven Wiederholen",
  QUIZ: "ein Multiple-Choice-Quiz",
  INFOGRAPHIC: "eine visuelle Infografik",
};

const FALLBACKS = [
  "Die wichtigsten Aussagen im Überblick",
  "Überraschende Details und Zusammenhänge",
  "Offene Fragen und Kontroversen",
];

export async function generateArtifactSuggestions(
  user: SessionUser,
  input: {
    notebookId: string;
    kind: ArtifactKind;
    sourceIds: string[];
    noteIds: string[];
    model?: string;
  },
): Promise<string[]> {
  const context = await loadArtifactContext(user, input.notebookId, input.sourceIds, input.noteIds);

  try {
    const result = await generateJson(suggestionsSchema, {
      system:
        "Du bist ein deutschsprachiger Lernassistent und antwortest ausschließlich mit gültigem JSON.",
      prompt: `Du planst ${KIND_HINTS[input.kind]} mit dem Titel „${ARTIFACT_LABELS[input.kind]}“ aus den folgenden Quellen und Notizen.

Schlage genau drei prägnante, unterschiedliche deutsche Fokusthemen vor, die sich direkt aus dem Material ergeben und für ${KIND_HINTS[input.kind]} besonders geeignet sind. Jedes Thema hat höchstens 9 Wörter, keine Nummerierung, keine Anführungszeichen und keine Rollenbezeichnungen.

Antworte ausschließlich mit JSON im Format {"suggestions":["...","...","..."]}.

Quellen und Notizen:
${truncate(context.context, 9_000)}`,
      maxOutputTokens: 500,
      model: input.model ? getModelById(input.model) : undefined,
      abortSignal: AbortSignal.timeout(25_000),
    });

    const suggestions = result.suggestions
      .map((suggestion) => suggestion.replace(/^\s*[-*\d.)]+\s*/, "").trim())
      .filter((suggestion) => suggestion.length > 0)
      .slice(0, 3);
    return suggestions.length === 3 ? suggestions : FALLBACKS;
  } catch {
    return FALLBACKS;
  }
}
