"use client";

import { Compass, ExternalLink, LoaderCircle, Plus, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addDiscoveryAsSource } from "@/app/actions/notebooks";
import type { WorkspaceDiscovery } from "@/components/notebooks/types";
import { Button } from "@/components/ui/button";
import { truncate } from "@/lib/utils";

export function DiscoveryPanel({
  notebookId,
  discoveries,
  readySources,
}: {
  notebookId: string;
  discoveries: WorkspaceDiscovery[];
  readySources: number;
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function generate() {
    setGenerating(true);
    try {
      const response = await fetch("/api/discovery", {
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
            : "Entdeckungen konnten nicht geladen werden.";
        throw new Error(message);
      }
      toast.success("Entdeckungen aktualisiert");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
    } finally {
      setGenerating(false);
    }
  }

  function add(discovery: WorkspaceDiscovery) {
    setAddingId(discovery.id);
    startTransition(async () => {
      const result = await addDiscoveryAsSource(
        notebookId,
        discovery.title,
        discovery.url,
        discovery.reason,
      );
      if (!result.ok) {
        toast.error(result.error);
      } else {
        toast.success("Quelle hinzugefügt", {
          description: "Die Webseite wird im Hintergrund verarbeitet.",
        });
        router.refresh();
      }
      setAddingId(null);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium">Entdeckungen</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            Verwandte Quellen und Suchbegriffe, abgeleitet aus deinem Notebook.
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="outline"
          onClick={generate}
          disabled={generating || readySources === 0}
          aria-label="Entdeckungen aktualisieren"
        >
          {generating ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
        </Button>
      </div>

      {discoveries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-5 text-center">
          <Compass className="mx-auto mb-2 size-7 text-muted-foreground" />
          <p className="text-sm font-medium">Noch keine Entdeckungen</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {readySources === 0
              ? "Füge zuerst eine Quelle hinzu."
              : "Finde verwandte Wikipedia-Artikel zu deinem Thema."}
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
              <Compass className="size-3.5" />
            )}
            Entdecken
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {discoveries.map((discovery) => (
            <article key={discovery.id} className="rounded-xl border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <a
                  href={discovery.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="min-w-0 flex-1"
                >
                  <h3 className="flex items-start gap-1.5 text-[13px] font-semibold leading-snug hover:text-primary">
                    <span className="line-clamp-2">{discovery.title}</span>
                    <ExternalLink className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                    {truncate(discovery.reason, 180)}
                  </p>
                </a>
                <Button
                  size="icon-sm"
                  variant="outline"
                  className="size-7 shrink-0"
                  onClick={() => add(discovery)}
                  disabled={isPending && addingId === discovery.id}
                  aria-label="Als Quelle hinzufügen"
                  title="Als Quelle hinzufügen"
                >
                  {isPending && addingId === discovery.id ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
