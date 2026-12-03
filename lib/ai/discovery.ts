import "server-only";

import { z } from "zod";
import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { truncate } from "@/lib/utils";
import { buildSourceContext, loadNotebookContext } from "./context";
import { generateJson } from "./json";
import { DISCOVERY_QUERIES_PROMPT } from "./prompts";

const queriesSchema = z.array(z.string().trim().min(2).max(100)).min(2).max(6);

const wikipediaSchema = z.object({
  query: z
    .object({
      search: z
        .array(
          z.object({
            title: z.string(),
            snippet: z.string().optional().default(""),
            pageid: z.number().optional(),
          }),
        )
        .optional()
        .default([]),
    })
    .optional(),
});

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchWikipedia(query: string): Promise<Array<{ title: string; reason: string }>> {
  const endpoint = new URL("https://de.wikipedia.org/w/api.php");
  endpoint.searchParams.set("action", "query");
  endpoint.searchParams.set("list", "search");
  endpoint.searchParams.set("srsearch", query);
  endpoint.searchParams.set("srlimit", "3");
  endpoint.searchParams.set("format", "json");
  endpoint.searchParams.set("origin", "*");

  const response = await fetch(endpoint, {
    signal: AbortSignal.timeout(12_000),
    headers: { "user-agent": "NotebookLM/1.0 (Discovery)" },
  });

  if (!response.ok) {
    return [];
  }

  const parsed = wikipediaSchema.safeParse(await response.json());
  if (!parsed.success) {
    return [];
  }

  return (parsed.data.query?.search ?? []).map((entry) => ({
    title: entry.title,
    reason: entry.snippet
      ? truncate(stripHtml(entry.snippet), 220)
      : `Verwandter Wikipedia-Artikel zu „${query}“.`,
  }));
}

export async function generateDiscoveries(user: SessionUser, notebookId: string) {
  const context = await loadNotebookContext(user, notebookId);
  const sourceContext = buildSourceContext(context.sources, {
    perSourceChars: 2_500,
    totalChars: 12_000,
  });

  let queries: string[];

  try {
    queries = await generateJson(queriesSchema, {
      system:
        "Du hilfst bei deutschsprachiger Recherche und antwortest ausschließlich mit gültigem JSON.",
      prompt: `${DISCOVERY_QUERIES_PROMPT}

Notebook: ${context.notebook.title}
${context.notebook.description ?? ""}

Quellen:
${sourceContext}`,
      maxOutputTokens: 800,
    });
  } catch {
    queries = [context.notebook.title, ...context.sources.map((source) => source.title)].slice(
      0,
      4,
    );
  }

  const results = await Promise.all(queries.slice(0, 5).map((query) => searchWikipedia(query)));
  const unique = new Map<string, { title: string; reason: string }>();

  for (const entry of results.flat()) {
    if (!unique.has(entry.title)) {
      unique.set(entry.title, entry);
    }
  }

  const db = getUserDb(user);
  await db.discovery.deleteMany({ where: { notebookId } });

  const entries = [...unique.values()].slice(0, 8);

  if (entries.length === 0) {
    entries.push({
      title: `Wikipedia-Suche: ${context.notebook.title}`,
      reason: "Direkte Suche nach verwandten Artikeln.",
    });
  }

  for (const entry of entries) {
    await db.discovery.create({
      data: {
        notebookId,
        title: entry.title,
        url: entry.title.startsWith("Wikipedia-Suche:")
          ? `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(context.notebook.title)}`
          : `https://de.wikipedia.org/wiki/${encodeURIComponent(entry.title.replace(/ /g, "_"))}`,
        reason: truncate(entry.reason, 400),
        kind: "WIKIPEDIA",
      },
    });
  }

  return db.discovery.findMany({
    where: { notebookId },
    orderBy: { createdAt: "desc" },
  });
}
