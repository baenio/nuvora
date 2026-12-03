import "server-only";

import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { truncate } from "@/lib/utils";

export type NotebookSourceContext = {
  notebook: { id: string; title: string; description: string | null };
  sources: Array<{
    id: string;
    title: string;
    kind: string;
    content: string;
    wordCount: number;
  }>;
};

export async function loadNotebookContext(
  user: SessionUser,
  notebookId: string,
): Promise<NotebookSourceContext> {
  const db = getUserDb(user);
  const notebook = await db.notebook.findFirst({
    where: { id: notebookId },
    select: {
      id: true,
      title: true,
      description: true,
      sources: {
        where: { status: "READY" },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          title: true,
          kind: true,
          content: true,
          wordCount: true,
        },
      },
    },
  });

  if (!notebook) {
    throw new Error("Notebook nicht gefunden.");
  }

  if (notebook.sources.length === 0) {
    throw new Error("Füge zuerst mindestens eine fertig verarbeitete Quelle hinzu.");
  }

  return {
    notebook: {
      id: notebook.id,
      title: notebook.title,
      description: notebook.description,
    },
    sources: notebook.sources,
  };
}

export function buildSourceContext(
  sources: NotebookSourceContext["sources"],
  options?: { perSourceChars?: number; totalChars?: number },
): string {
  const perSource = options?.perSourceChars ?? 7_000;
  const total = options?.totalChars ?? 45_000;
  let remaining = total;
  const parts: string[] = [];

  for (const source of sources) {
    if (remaining <= 0) {
      break;
    }
    const budget = Math.min(perSource, remaining);
    const excerpt = truncate(source.content, budget);
    parts.push(`### Quelle: ${source.title}\n${excerpt}`);
    remaining -= excerpt.length;
  }

  return parts.join("\n\n---\n\n");
}

export function sourceTitles(sources: NotebookSourceContext["sources"]): string[] {
  return sources.map((source) => source.title);
}
