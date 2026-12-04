import "server-only";

import { z } from "zod";
import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { generateJson } from "./json";
import { SUGGESTIONS_PROMPT } from "./prompts";
import { getModelById } from "./provider";

const suggestionsSchema = z.array(z.string().trim().min(5).max(180)).min(1).max(4);

const FALLBACKS = [
  "Welche Aussagen widersprechen sich in den Quellen?",
  "Fasse die wichtigsten Punkte in drei Sätzen zusammen.",
  "Welche Fragen lassen die Quellen offen?",
];

export async function generateSuggestions(
  user: SessionUser,
  input: { notebookId: string; answer: string; messageId?: string; model?: string },
): Promise<string[]> {
  let suggestions: string[];

  try {
    suggestions = await generateJson(suggestionsSchema, {
      system:
        "Du bist ein deutschsprachiger Lernassistent und antwortest ausschließlich mit gültigem JSON.",
      prompt: `${SUGGESTIONS_PROMPT}

Bisherige Antwort:
${input.answer.slice(0, 8_000)}`,
      maxOutputTokens: 400,
      model: input.model ? getModelById(input.model) : undefined,
    });
  } catch {
    suggestions = FALLBACKS;
  }

  const cleaned = suggestions
    .map((suggestion) => suggestion.replace(/^\s*[-*\d.]+\s*/, "").trim())
    .filter((suggestion) => suggestion.length > 0)
    .slice(0, 3);

  if (input.messageId) {
    try {
      const db = getUserDb(user);
      await db.chatMessage.updateMany({
        where: { id: input.messageId, notebookId: input.notebookId },
        data: { suggestions: cleaned },
      });
    } catch {
      // Suggestions are helpful but not critical; keep the stream usable.
    }
  }

  return cleaned.length > 0 ? cleaned : FALLBACKS;
}
