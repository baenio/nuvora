"use client";

import { LoaderCircle, Network, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { MindMapData } from "@/lib/mindmap-schema";

type Position = { x: number; y: number };

export function MindMapPanel({
  notebookId,
  data,
  readySources,
}: {
  notebookId: string;
  data: MindMapData | null;
  readySources: number;
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState(false);
  const layout = useMemo(() => buildLayout(data), [data]);

  async function generate() {
    setGenerating(true);
    try {
      const response = await fetch("/api/mindmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notebookId }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Die Mindmap konnte nicht erstellt werden.";
        throw new Error(message);
      }
      toast.success("Mindmap erstellt");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium">Mindmap der Quellen</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            Themen, Quellen und Schlagwörter im Zusammenhang.
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="outline"
          onClick={generate}
          disabled={generating || readySources === 0}
          aria-label="Mindmap neu erstellen"
        >
          {generating ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
        </Button>
      </div>

      {!layout ? (
        <div className="rounded-xl border border-dashed border-border p-5 text-center">
          <Network className="mx-auto mb-2 size-7 text-muted-foreground" />
          <p className="text-sm font-medium">Noch keine Mindmap</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {readySources === 0
              ? "Füge zuerst eine fertig verarbeitete Quelle hinzu."
              : "Erstelle eine visuelle Übersicht über deine Quellen."}
          </p>
          <Button
            size="sm"
            className="mt-3 gap-1.5"
            onClick={generate}
            disabled={generating || readySources === 0}
          >
            {generating ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Network className="size-3.5" />
            )}
            Mindmap erstellen
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card scrollbar-thin">
          <svg
            viewBox="0 0 640 460"
            className="h-auto w-full min-w-[520px]"
            role="img"
            aria-label="Mindmap"
          >
            {layout.edges.map((edge) => (
              <line
                key={`${edge.from}-${edge.to}`}
                x1={edge.fromPosition.x}
                y1={edge.fromPosition.y}
                x2={edge.toPosition.x}
                y2={edge.toPosition.y}
                stroke="var(--border)"
                strokeWidth={1.5}
              />
            ))}
            {layout.nodes.map((node) => (
              <g key={node.id}>
                <circle
                  cx={node.position.x}
                  cy={node.position.y}
                  r={node.depth === 0 ? 38 : node.depth === 1 ? 23 : 14}
                  fill={
                    node.depth === 0
                      ? "var(--primary)"
                      : node.depth === 1
                        ? "var(--card)"
                        : "var(--secondary)"
                  }
                  stroke={node.depth === 1 ? "var(--border)" : "transparent"}
                  strokeWidth={1.5}
                />
                <text
                  x={node.position.x}
                  y={node.position.y + (node.depth === 0 ? 4 : node.depth === 1 ? 3 : 3)}
                  textAnchor="middle"
                  fontSize={node.depth === 0 ? 11 : node.depth === 1 ? 8 : 7}
                  fontWeight={node.depth < 2 ? 600 : 400}
                  fill={node.depth === 0 ? "var(--primary-foreground)" : "var(--foreground)"}
                >
                  {node.depth === 0
                    ? shorten(node.label, 18)
                    : node.depth === 1
                      ? shorten(node.label, 17)
                      : shorten(node.label, 13)}
                </text>
                <title>{node.label}</title>
              </g>
            ))}
          </svg>
          <div className="border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
            {data?.nodes.length ?? 0} Knoten · aus deinen Quellen erstellt
          </div>
        </div>
      )}
    </div>
  );
}

function shorten(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function buildLayout(data: MindMapData | null): {
  nodes: Array<{ id: string; label: string; depth: number; position: Position }>;
  edges: Array<{ from: string; to: string; fromPosition: Position; toPosition: Position }>;
} | null {
  if (!data || data.nodes.length === 0) {
    return null;
  }

  const root = data.nodes.find((node) => node.parentId === null) ?? data.nodes[0];
  if (!root) {
    return null;
  }

  const children = new Map<string, string[]>();
  for (const node of data.nodes) {
    if (!node.parentId) {
      continue;
    }
    const list = children.get(node.parentId) ?? [];
    list.push(node.id);
    children.set(node.parentId, list);
  }

  const positions = new Map<string, Position>();
  positions.set(root.id, { x: 320, y: 230 });
  const depthMap = new Map<string, number>([[root.id, 0]]);

  const primary = (children.get(root.id) ?? []).filter((id) => id !== root.id);
  const primaryNodes: string[] =
    primary.length > 0
      ? primary
      : data.nodes
          .filter((node) => node.id !== root.id)
          .slice(0, 6)
          .map((node) => node.id);

  primaryNodes.forEach((id, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(primaryNodes.length, 1) - Math.PI / 2;
    positions.set(id, {
      x: 320 + Math.cos(angle) * 180,
      y: 230 + Math.sin(angle) * 155,
    });
    depthMap.set(id, 1);
  });

  primaryNodes.forEach((sourceId) => {
    const position = positions.get(sourceId);
    const leaves = (children.get(sourceId) ?? []).slice(0, 4);
    if (!position) {
      return;
    }
    leaves.forEach((id, index) => {
      const angle = (Math.PI * 2 * index) / Math.max(leaves.length, 1) - Math.PI / 2;
      positions.set(id, {
        x: position.x + Math.cos(angle) * 58,
        y: position.y + Math.sin(angle) * 48,
      });
      depthMap.set(id, 2);
    });
  });

  for (const node of data.nodes) {
    if (!positions.has(node.id)) {
      positions.set(node.id, { x: 320, y: 230 });
      depthMap.set(node.id, 2);
    }
  }

  const nodes = data.nodes.map((node) => ({
    id: node.id,
    label: node.label,
    depth: depthMap.get(node.id) ?? 2,
    position: positions.get(node.id) ?? { x: 320, y: 230 },
  }));

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const edges = data.edges
    .map((edge) => {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (!fromNode || !toNode) {
        return null;
      }
      return {
        from: edge.from,
        to: edge.to,
        fromPosition: fromNode.position,
        toPosition: toNode.position,
      };
    })
    .filter((edge): edge is NonNullable<typeof edge> => edge !== null);

  return { nodes, edges };
}
