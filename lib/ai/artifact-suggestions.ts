import "server-only";

import { z } from "zod";
import { ARTIFACT_LABELS, type ArtifactKind } from "@/lib/artifacts";
import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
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

function sampleText(text: string, budget: number): string {
  const value = text.trim();
  if (value.length <= budget) {
    return value;
  }
  const part = Math.max(200, Math.floor(budget / 3));
  const middleStart = Math.max(part, Math.floor((value.length - part) / 2));
  return [
    value.slice(0, part).trim(),
    "…",
    value.slice(middleStart, middleStart + part).trim(),
    "…",
    value.slice(-part).trim(),
  ].join("\n");
}

async function loadSuggestionContext(
  user: SessionUser,
  notebookId: string,
  sourceIds: string[],
  noteIds: string[],
): Promise<{ notebookTitle: string; context: string; sourceCount: number; noteCount: number }> {
  const db = getUserDb(user);
  const notebook = await db.notebook.findFirst({
    where: { id: notebookId },
    select: {
      title: true,
      sources: {
        where: { id: { in: sourceIds }, status: "READY" },
        select: { id: true, title: true, content: true },
      },
      notes: {
        where: { id: { in: noteIds } },
        select: { id: true, title: true, content: true },
      },
    },
  });

  if (!notebook) {
    throw new Error("Notebook nicht gefunden.");
  }

  const sourcesById = new Map(notebook.sources.map((source) => [source.id, source]));
  const notesById = new Map(notebook.notes.map((note) => [note.id, note]));
  const sources = sourceIds
    .map((id) => sourcesById.get(id))
    .filter((source): source is NonNullable<typeof source> => Boolean(source));
  const notes = noteIds
    .map((id) => notesById.get(id))
    .filter((note): note is NonNullable<typeof note> => Boolean(note));

  if (sources.length + notes.length === 0) {
    throw new Error("Wähle mindestens eine Quelle oder Notiz mit Inhalt aus.");
  }

  const perSourceBudget = Math.max(
    900,
    Math.min(5_000, Math.floor(15_000 / Math.max(1, sources.length))),
  );
  const parts = sources.map(
    (source, index) =>
      `### Quelle ${index + 1}: ${source.title}\n${sampleText(source.content, perSourceBudget)}`,
  );

  let noteBudget = 3_000;
  for (const [index, note] of notes.entries()) {
    if (noteBudget <= 0) {
      break;
    }
    const budget = Math.min(1_500, noteBudget);
    parts.push(`### Notiz ${index + 1}: ${note.title}\n${sampleText(note.content, budget)}`);
    noteBudget -= budget;
  }

  return {
    notebookTitle: notebook.title,
    context: parts.join("\n\n---\n\n"),
    sourceCount: sources.length,
    noteCount: notes.length,
  };
}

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
  const context = await loadSuggestionContext(
    user,
    input.notebookId,
    input.sourceIds,
    input.noteIds,
  );

  try {
    const result = await generateJson(suggestionsSchema, {
      system:
        "Du bist ein deutschsprachiger Lernassistent und antwortest ausschließlich mit gültigem JSON.",
      prompt: `Du planst ${KIND_HINTS[input.kind]} mit dem Titel „${ARTIFACT_LABELS[input.kind]}“ aus den folgenden Quellen und Notizen.

Schlage genau drei prägnante, unterschiedliche deutsche Fokusthemen vor, die sich direkt aus dem Material ergeben und für ${KIND_HINTS[input.kind]} besonders geeignet sind. Die drei Vorschläge müssen über verschiedene Quellen streuen: Wenn mindestens drei Quellen vorhanden sind, leite jeden Vorschlag aus einer anderen Quelle ab. Wenn es weniger Quellen gibt, wähle trotzdem drei unterschiedliche Themenbereiche. Vermeide generische Themen und nenne keine Quellennamen im Vorschlag. Jedes Thema hat höchstens 9 Wörter, keine Nummerierung und keine Anführungszeichen.

Antworte ausschließlich mit JSON im Format {"suggestions":["...","...","..."]}.

Quellen und Notizen:
${context.context}`,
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
