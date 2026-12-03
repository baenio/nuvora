import "server-only";

import { z } from "zod";
import type { SessionUser } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { tokenize } from "@/lib/embeddings";
import type { MindMapData } from "@/lib/mindmap-schema";
import { truncate } from "@/lib/utils";
import { buildSourceContext, loadNotebookContext } from "./context";
import { generateJson } from "./json";
import { MIND_MAP_PROMPT } from "./prompts";

const mindMapSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: z.string().min(1).max(80),
        parentId: z.string().max(40).nullable().optional(),
      }),
    )
    .min(3)
    .max(30),
  edges: z
    .array(
      z.object({
        from: z.string().min(1).max(40),
        to: z.string().min(1).max(40),
      }),
    )
    .max(60)
    .optional()
    .default([]),
});

function fallbackMindMap(
  title: string,
  sources: Array<{ id: string; title: string; content: string }>,
): MindMapData {
  const rootId = "root";
  const nodes: MindMapData["nodes"] = [{ id: rootId, label: title, parentId: null }];
  const edges: MindMapData["edges"] = [];

  for (const source of sources.slice(0, 6)) {
    const sourceId = `source-${source.id}`;
    nodes.push({ id: sourceId, label: truncate(source.title, 48), parentId: rootId });
    edges.push({ from: rootId, to: sourceId });

    const frequencies = new Map<string, number>();
    for (const token of tokenize(source.content)) {
      if (token.length < 4) {
        continue;
      }
      frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    }

    const keywords = [...frequencies.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, 3)
      .map(([token]) => token);

    keywords.forEach((keyword, index) => {
      const nodeId = `${sourceId}-${index}`;
      nodes.push({ id: nodeId, label: keyword, parentId: sourceId });
      edges.push({ from: sourceId, to: nodeId });
    });
  }

  return { title, nodes, edges };
}

function normalizeMindMap(input: z.infer<typeof mindMapSchema>, title: string): MindMapData {
  const seen = new Set<string>();
  const nodes: MindMapData["nodes"] = [];

  for (const node of input.nodes) {
    if (seen.has(node.id)) {
      continue;
    }
    seen.add(node.id);
    nodes.push({
      id: node.id,
      label: node.label,
      parentId: node.parentId ?? null,
    });
  }

  const validIds = new Set(nodes.map((node) => node.id));
  const normalizedNodes = nodes.map((node) => ({
    ...node,
    parentId: node.parentId && validIds.has(node.parentId) ? node.parentId : null,
  }));

  const edges = (input.edges ?? []).filter(
    (edge) => validIds.has(edge.from) && validIds.has(edge.to),
  );

  return { title, nodes: normalizedNodes, edges };
}

export async function generateMindMap(user: SessionUser, notebookId: string): Promise<MindMapData> {
  const context = await loadNotebookContext(user, notebookId);
  const sourceContext = buildSourceContext(context.sources, {
    perSourceChars: 4_000,
    totalChars: 24_000,
  });

  let data: MindMapData;

  try {
    const generated = await generateJson(mindMapSchema, {
      system:
        "Du erstellst strukturierte Mindmaps auf Deutsch. Antworte ausschließlich mit gültigem JSON.",
      prompt: `${MIND_MAP_PROMPT}

Notebook: ${context.notebook.title}

Quellen:
${sourceContext}`,
      maxOutputTokens: 2_000,
    });
    data = normalizeMindMap(generated, context.notebook.title);
  } catch {
    data = fallbackMindMap(context.notebook.title, context.sources);
  }

  const db = getUserDb(user);
  const existing = await db.mindMap.findFirst({ where: { notebookId } });

  if (existing) {
    await db.mindMap.update({
      where: { id: existing.id },
      data: { data },
    });
  } else {
    await db.mindMap.create({
      data: { notebookId, data },
    });
  }

  return data;
}
