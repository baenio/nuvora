import "server-only";

import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { STUDIO_LABELS } from "@/lib/studio-meta";
import { getErrorMessage } from "@/lib/utils";
import type { StudioKind } from "@/zenstack/models";
import { buildSourceContext, loadNotebookContext } from "./context";
import { STUDIO_PROMPTS } from "./prompts";
import { generateTextWithFallback } from "./provider";

export async function generateStudioOutput(
  user: SessionUser,
  notebookId: string,
  kind: StudioKind,
) {
  const context = await loadNotebookContext(user, notebookId);
  const sourceContext = buildSourceContext(context.sources);

  const result = await generateTextWithFallback({
    system:
      "Du bist NotebookLM und erstellst deutschsprachige Lern- und Recherchematerialien ausschließlich aus den bereitgestellten Quellen. Erfinde nichts hinzu. Verwende sauberes Markdown.",
    prompt: `${STUDIO_PROMPTS[kind]}

Notebook: ${context.notebook.title}

Quellen:
${sourceContext}`,
    maxOutputTokens: 6_000,
  });

  const content = result.text.trim();
  if (!content) {
    throw new Error("Die KI hat keine Ausgabe erzeugt. Bitte versuche es erneut.");
  }

  const db = getUserDb(user);
  const existing = await db.studioOutput.findFirst({
    where: { notebookId, kind },
    orderBy: { updatedAt: "desc" },
  });

  if (existing) {
    return db.studioOutput.update({
      where: { id: existing.id },
      data: {
        content,
        title: STUDIO_LABELS[kind],
      },
    });
  }

  return db.studioOutput.create({
    data: {
      notebookId,
      kind,
      title: STUDIO_LABELS[kind],
      content,
    },
  });
}

export async function maybeGenerateAutoSummary(
  user: SessionUser,
  notebookId: string,
): Promise<void> {
  try {
    const db = getUserDb(user);
    const existing = await db.studioOutput.findFirst({
      where: { notebookId, kind: "SUMMARY" },
      select: { id: true },
    });

    if (existing) {
      return;
    }

    const ready = await db.source.count({
      where: { notebookId, status: "READY" },
    });

    if (ready === 0) {
      return;
    }

    await generateStudioOutput(user, notebookId, "SUMMARY");
  } catch (error) {
    console.error("Auto summary failed", getErrorMessage(error));
  }
}
