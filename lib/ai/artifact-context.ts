import "server-only";

import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { truncate } from "@/lib/utils";

export async function loadArtifactContext(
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
        select: { title: true, content: true },
      },
      notes: {
        where: { id: { in: noteIds } },
        select: { title: true, content: true },
      },
    },
  });

  if (!notebook) {
    throw new Error("Notebook nicht gefunden.");
  }

  const parts: string[] = [];
  let remaining = 45_000;

  for (const source of notebook.sources) {
    if (remaining <= 0) {
      break;
    }
    const excerpt = truncate(source.content, Math.min(7_000, remaining));
    parts.push(`### Quelle: ${source.title}\n${excerpt}`);
    remaining -= excerpt.length;
  }

  for (const note of notebook.notes) {
    if (remaining <= 0) {
      break;
    }
    const excerpt = truncate(note.content, Math.min(4_000, remaining));
    parts.push(`### Notiz: ${note.title}\n${excerpt}`);
    remaining -= excerpt.length;
  }

  if (parts.length === 0) {
    throw new Error("Wähle mindestens eine Quelle oder Notiz mit Inhalt aus.");
  }

  return {
    notebookTitle: notebook.title,
    context: parts.join("\n\n---\n\n"),
    sourceCount: notebook.sources.length,
    noteCount: notebook.notes.length,
  };
}
