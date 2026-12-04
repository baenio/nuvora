"use client";

import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  ChevronsUpDown,
  Library,
  MessagesSquare,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ModelSettingsDialog } from "@/components/model-settings-dialog";
import { NewNotebookDialog } from "@/components/notebooks/new-notebook-dialog";
import { NotebookMenu } from "@/components/notebooks/notebook-menu";
import type { WorkspaceData, WorkspaceSource } from "@/components/notebooks/types";
import { NotesPanel } from "@/components/notes/notes-panel";
import { SourceViewer } from "@/components/sources/source-viewer";
import { SourcesPanel } from "@/components/sources/sources-panel";
import { StudioPanel } from "@/components/studio/studio-panel";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChatCitation } from "@/lib/types";
import { cn } from "@/lib/utils";

const statusResponseSchema = z.object({
  sources: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      status: z.string(),
      wordCount: z.number(),
      errorMessage: z.string().nullable(),
    }),
  ),
  artifacts: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      kind: z.string(),
      status: z.string(),
      error: z.string().nullable(),
    }),
  ),
});

type MobileTab = "sources" | "chat" | "studio";

export function NotebookWorkspace({ data }: { data: WorkspaceData }) {
  const router = useRouter();
  const [sources, setSources] = useState<WorkspaceSource[]>(data.sources);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    data.sources.map((source) => source.id),
  );
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>(() =>
    data.notes.map((note) => note.id),
  );
  const [composer, setComposer] = useState("");
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerSource, setViewerSource] = useState<WorkspaceSource | null>(null);
  const [viewerChunkId, setViewerChunkId] = useState<string | null>(null);
  const [newNotebookOpen, setNewNotebookOpen] = useState(false);
  const knownIdsRef = useRef(new Set(data.sources.map((source) => source.id)));
  const knownNoteIdsRef = useRef(new Set(data.notes.map((note) => note.id)));

  useEffect(() => {
    const newSourceIds = data.sources
      .filter((source) => !knownIdsRef.current.has(source.id))
      .map((source) => source.id);
    knownIdsRef.current = new Set(data.sources.map((source) => source.id));

    setSources(data.sources);
    setSelectedIds((previous) => {
      const next = new Set(previous);
      for (const id of newSourceIds) {
        next.add(id);
      }
      return [...next].filter((id) => data.sources.some((source) => source.id === id));
    });
  }, [data.sources]);

  useEffect(() => {
    const newNoteIds = data.notes
      .filter((note) => !knownNoteIdsRef.current.has(note.id))
      .map((note) => note.id);
    knownNoteIdsRef.current = new Set(data.notes.map((note) => note.id));

    setSelectedNoteIds((previous) => {
      const next = new Set(previous);
      for (const id of newNoteIds) {
        next.add(id);
      }
      return [...next].filter((id) => data.notes.some((note) => note.id === id));
    });
  }, [data.notes]);

  const statusKey = [
    ...sources.map((source) => `${source.id}:${source.status}`),
    ...data.artifacts.map((artifact) => `${artifact.id}:${artifact.status}`),
  ].join("|");

  useEffect(() => {
    const hasPending =
      sources.some((source) => source.status === "PENDING" || source.status === "PROCESSING") ||
      data.artifacts.some(
        (artifact) => artifact.status === "PENDING" || artifact.status === "GENERATING",
      );
    if (!hasPending) {
      return;
    }

    let stopped = false;

    async function poll() {
      try {
        const response = await fetch(`/api/notebooks/${data.notebook.id}/status`, {
          cache: "no-store",
        });
        if (!response.ok) {
          return;
        }
        const parsed = statusResponseSchema.safeParse(await response.json());
        if (!parsed.success) {
          return;
        }

        let becameReady = false;
        let becameError = false;

        setSources((previous) =>
          previous.map((source) => {
            const update = parsed.data.sources.find((entry) => entry.id === source.id);
            if (!update) {
              return source;
            }
            if (update.status === "READY" && source.status !== "READY") {
              becameReady = true;
            }
            if (update.status === "ERROR" && source.status !== "ERROR") {
              becameError = true;
            }
            return {
              ...source,
              title: update.title,
              status: update.status,
              wordCount: update.wordCount,
              errorMessage: update.errorMessage,
            };
          }),
        );

        if (becameReady) {
          toast.success("Quelle fertig verarbeitet");
          router.refresh();
        }
        if (becameError) {
          toast.error("Eine Quelle konnte nicht verarbeitet werden.");
          router.refresh();
        }

        const artifactChanged = parsed.data.artifacts.some((artifact) => {
          const previous = data.artifacts.find((entry) => entry.id === artifact.id);
          return (
            (artifact.status === "READY" || artifact.status === "ERROR") &&
            previous?.status !== artifact.status
          );
        });

        if (artifactChanged) {
          router.refresh();
        }
      } catch {
        // Polling is best-effort; the next tick retries.
      }
    }

    const interval = window.setInterval(() => {
      if (!stopped) {
        void poll();
      }
    }, 3500);
    void poll();

    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [statusKey, data.notebook.id, router]);

  function openSource(source: WorkspaceSource, chunkId: string | null = null) {
    setViewerSource(source);
    setViewerChunkId(chunkId);
    setViewerOpen(true);
  }

  function openCitation(citation: ChatCitation) {
    const source = sources.find((entry) => entry.id === citation.sourceId);
    if (!source) {
      toast.error("Die zitierte Quelle ist nicht mehr verfügbar.");
      return;
    }
    openSource(source, citation.chunkId);
  }

  function askAboutSelection(quote: string) {
    setComposer(`Beziehe dich auf diese Textstelle: „${quote}“\n\n`);
    setViewerOpen(false);
    setMobileTab("chat");
    window.setTimeout(() => {
      document.getElementById("chat-composer")?.focus();
    }, 100);
  }

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background/90 px-4 backdrop-blur sm:px-8">
        <div className="flex min-w-0 items-center gap-1">
          <Button asChild variant="ghost" size="icon-sm" aria-label="Zurück zu den Notebooks">
            <Link href="/notebooks">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-secondary"
              >
                <span className="max-w-[38vw] truncate text-sm font-semibold sm:max-w-[320px]">
                  {data.notebook.title}
                </span>
                <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuLabel>Notebook wechseln</DropdownMenuLabel>
              {data.notebooks.map((notebook) => (
                <DropdownMenuItem key={notebook.id} asChild>
                  <Link href={`/notebooks/${notebook.id}`} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate">{notebook.title}</span>
                    {notebook.id === data.notebook.id ? (
                      <Check className="size-3.5 shrink-0 text-primary" />
                    ) : null}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onSelect={() => setNewNotebookOpen(true)}>
                <Plus className="size-4" />
                Neues Notebook
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/notebooks">Alle Notebooks</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex items-center gap-1">
          <NotebookMenu
            notebookId={data.notebook.id}
            title={data.notebook.title}
            shareToken={data.notebook.shareToken}
            redirectAfterDelete
          />
          <ModelSettingsDialog />
          <ThemeSwitcher />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[300px_minmax(0,1fr)_300px] xl:grid-cols-[340px_minmax(0,1fr)_340px]">
        <aside
          className={cn(
            "min-h-0 min-w-0 border-r border-border/70 lg:flex",
            mobileTab === "sources" ? "flex flex-1" : "hidden",
          )}
        >
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1.25fr)_minmax(0,1fr)] divide-y divide-border/70">
            <SourcesPanel
              notebookId={data.notebook.id}
              sources={sources}
              selectedIds={selectedIds}
              onToggle={(sourceId) =>
                setSelectedIds((previous) =>
                  previous.includes(sourceId)
                    ? previous.filter((id) => id !== sourceId)
                    : [...previous, sourceId],
                )
              }
              onToggleAll={(selected) =>
                setSelectedIds(selected ? sources.map((source) => source.id) : [])
              }
              onOpenSource={(source) => openSource(source)}
            />
            <NotesPanel
              notebookId={data.notebook.id}
              notes={data.notes}
              selectedIds={selectedNoteIds}
              onToggle={(noteId) =>
                setSelectedNoteIds((previous) =>
                  previous.includes(noteId)
                    ? previous.filter((id) => id !== noteId)
                    : [...previous, noteId],
                )
              }
              onToggleAll={(selected) =>
                setSelectedNoteIds(selected ? data.notes.map((note) => note.id) : [])
              }
            />
          </div>
        </aside>

        <div
          className={cn(
            "min-h-0 min-w-0 lg:flex lg:flex-1",
            mobileTab === "chat" ? "flex flex-1" : "hidden",
          )}
        >
          <ChatPanel
            notebookId={data.notebook.id}
            initialMessages={data.messages}
            selectedSourceIds={selectedIds}
            composer={composer}
            onComposerChange={setComposer}
            onCitationClick={openCitation}
          />
        </div>

        <aside
          className={cn(
            "min-h-0 min-w-0 border-l border-border/70 lg:flex",
            mobileTab === "studio" ? "flex flex-1" : "hidden",
          )}
        >
          <StudioPanel
            notebookId={data.notebook.id}
            artifacts={data.artifacts}
            selectedSourceIds={selectedIds}
            selectedNoteIds={selectedNoteIds}
          />
        </aside>
      </div>

      <nav className="grid shrink-0 grid-cols-3 border-t border-border bg-card lg:hidden">
        <MobileTabButton
          icon={<Library className="size-4" />}
          label="Quellen"
          active={mobileTab === "sources"}
          onClick={() => setMobileTab("sources")}
        />
        <MobileTabButton
          icon={<MessagesSquare className="size-4" />}
          label="Chat"
          active={mobileTab === "chat"}
          onClick={() => setMobileTab("chat")}
        />
        <MobileTabButton
          icon={<BookOpenCheck className="size-4" />}
          label="Studio"
          active={mobileTab === "studio"}
          onClick={() => setMobileTab("studio")}
        />
      </nav>

      <NewNotebookDialog open={newNotebookOpen} onOpenChange={setNewNotebookOpen} />

      <SourceViewer
        source={viewerSource}
        open={viewerOpen}
        initialChunkId={viewerChunkId}
        onOpenChange={setViewerOpen}
        onAskAboutSelection={askAboutSelection}
      />
    </main>
  );
}

function MobileTabButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-1 py-2 text-[10px] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  );
}
