"use client";

import {
  AlertCircle,
  AudioLines,
  BarChart3,
  ChevronRight,
  FileText,
  Layers,
  ListChecks,
  LoaderCircle,
  type LucideIcon,
  Network,
  Plus,
  Presentation,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteStudioOutput } from "@/app/actions/notebooks";
import type { WorkspaceArtifact } from "@/components/notebooks/types";
import { ArtifactViewer } from "@/components/studio/artifact-viewer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  ARTIFACT_DESCRIPTIONS,
  ARTIFACT_KINDS,
  ARTIFACT_LABELS,
  type ArtifactKind,
} from "@/lib/artifacts";
import { cn, relativeTime } from "@/lib/utils";
import type { StudioKind } from "@/zenstack/models";

const ICONS: Record<ArtifactKind, LucideIcon> = {
  AUDIO_OVERVIEW: AudioLines,
  SLIDE_DECK: Presentation,
  VIDEO_OVERVIEW: Video,
  MIND_MAP: Network,
  REPORT: FileText,
  FLASHCARDS: Layers,
  QUIZ: ListChecks,
  INFOGRAPHIC: BarChart3,
};

function toArtifactKind(kind: StudioKind): ArtifactKind | null {
  return (ARTIFACT_KINDS as readonly string[]).includes(kind) ? (kind as ArtifactKind) : null;
}

export function StudioPanel({
  notebookId,
  artifacts,
  selectedSourceIds,
  selectedNoteIds,
}: {
  notebookId: string;
  artifacts: WorkspaceArtifact[];
  selectedSourceIds: string[];
  selectedNoteIds: string[];
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState<ArtifactKind | null>(null);
  const [viewer, setViewer] = useState<{
    artifact: WorkspaceArtifact;
    kind: ArtifactKind;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectionCount = selectedSourceIds.length + selectedNoteIds.length;
  const normalizedQuery = query.trim().toLowerCase();
  const visibleArtifacts = artifacts
    .map((artifact) => ({ artifact, kind: toArtifactKind(artifact.kind) }))
    .filter(
      (entry): entry is { artifact: WorkspaceArtifact; kind: ArtifactKind } => entry.kind !== null,
    )
    .filter(({ artifact, kind }) => {
      if (!normalizedQuery) {
        return true;
      }
      return (
        artifact.title.toLowerCase().includes(normalizedQuery) ||
        ARTIFACT_LABELS[kind].toLowerCase().includes(normalizedQuery)
      );
    });

  async function create(kind: ArtifactKind) {
    if (selectionCount === 0) {
      toast.error("Wähle mindestens eine Quelle oder Notiz aus.");
      return;
    }

    setCreating(kind);
    try {
      const response = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notebookId,
          kind,
          sourceIds: selectedSourceIds,
          noteIds: selectedNoteIds,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Die Ausgabe konnte nicht gestartet werden.";
        throw new Error(message);
      }
      toast.success(`${ARTIFACT_LABELS[kind]} wird erstellt`);
      setCreateOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
    } finally {
      setCreating(null);
    }
  }

  function remove(artifact: WorkspaceArtifact) {
    startTransition(async () => {
      const result = await deleteStudioOutput(artifact.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Ausgabe gelöscht");
      router.refresh();
    });
  }

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-sidebar/30">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Studio</h2>
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Studio durchsuchen"
            title="Studio durchsuchen"
            onClick={() => {
              setSearchOpen((open) => !open);
              if (searchOpen) {
                setQuery("");
              }
            }}
          >
            <Search className="size-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Ausgabe erstellen"
            title="Ausgabe erstellen"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" />
          </Button>
        </div>
      </header>

      {searchOpen ? (
        <div className="absolute left-3 right-3 top-12 z-20">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 shadow-xl">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Studio durchsuchen"
              aria-label="Studio durchsuchen"
              className="h-7 border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0"
            />
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setQuery("");
              }}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Suche schließen"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2">
        {visibleArtifacts.length === 0 && artifacts.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <Sparkles className="mx-auto mb-2 size-5 text-muted-foreground" />
            <p className="text-sm font-medium">Noch nichts erstellt</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Erstelle Audios, Foliensätze, Videos, Lernkarten, Quizze und mehr aus deinen Quellen
              und Notizen.
            </p>
            <Button size="sm" className="mt-3 gap-1.5" onClick={() => setCreateOpen(true)}>
              <Plus className="size-3.5" />
              Etwas erstellen
            </Button>
          </div>
        ) : null}

        {artifacts.length > 0 && visibleArtifacts.length === 0 ? (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            Nichts gefunden.
          </p>
        ) : null}

        <div className="flex flex-col gap-1">
          {visibleArtifacts.map(({ artifact, kind }) => {
            const Icon = ICONS[kind];
            const ready = artifact.status === "READY";
            const busy = artifact.status === "GENERATING" || artifact.status === "PENDING";
            return (
              <article key={artifact.id} className="group">
                <div className="flex items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-card/70">
                  <button
                    type="button"
                    onClick={() => ready && setViewer({ artifact, kind })}
                    disabled={!ready}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-default"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
                      {busy ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Icon className="size-3.5" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">
                        {artifact.title}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                        {ARTIFACT_LABELS[kind]}
                        <span aria-hidden>·</span>
                        {busy
                          ? "Wird erstellt …"
                          : artifact.status === "ERROR"
                            ? "Fehler"
                            : relativeTime(artifact.createdAt)}
                      </span>
                    </span>
                    {artifact.status === "ERROR" ? (
                      <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                    ) : ready ? (
                      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : null}
                  </button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-7 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive data-[state=open]:opacity-100 max-sm:opacity-100"
                    onClick={() => remove(artifact)}
                    disabled={isPending}
                    aria-label="Ausgabe löschen"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                {artifact.status === "ERROR" && artifact.error ? (
                  <p className="mx-2 mb-2 pl-9 text-[10px] leading-relaxed text-destructive">
                    {artifact.error}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Ausgabe erstellen</DialogTitle>
            <DialogDescription>
              {selectionCount > 0
                ? `${selectedSourceIds.length} Quellen und ${selectedNoteIds.length} Notizen ausgewählt.`
                : "Wähle links mindestens eine Quelle oder Notiz aus."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid max-h-[65dvh] gap-2 overflow-y-auto sm:grid-cols-2">
            {ARTIFACT_KINDS.map((kind) => {
              const Icon = ICONS[kind];
              const active = creating === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => void create(kind)}
                  disabled={Boolean(creating) || selectionCount === 0}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border border-border p-3.5 text-left transition-colors",
                    selectionCount > 0
                      ? "hover:border-primary/35 hover:bg-secondary/50"
                      : "opacity-55",
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
                    {active ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Icon className="size-4" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{ARTIFACT_LABELS[kind]}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                      {ARTIFACT_DESCRIPTIONS[kind]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <ArtifactViewer
        artifact={viewer?.artifact ?? null}
        kind={viewer?.kind ?? null}
        open={Boolean(viewer)}
        onOpenChange={(open) => !open && setViewer(null)}
      />
    </section>
  );
}
