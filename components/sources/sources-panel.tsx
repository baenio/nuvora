"use client";

import {
  AlertCircle,
  File,
  FileText,
  Globe2,
  Library,
  LoaderCircle,
  Mic,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  StickyNote,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteSource } from "@/app/actions/notebooks";
import type { WorkspaceSource } from "@/components/notebooks/types";
import { AddSourceDialog } from "@/components/sources/add-source-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function sourceIcon(kind: string) {
  const className = "size-3.5";
  switch (kind) {
    case "URL":
      return <Globe2 className={className} />;
    case "YOUTUBE":
      return <Video className={className} />;
    case "AUDIO":
      return <Mic className={className} />;
    case "NOTE":
      return <StickyNote className={className} />;
    case "PDF":
    case "DOCX":
    case "TXT":
    case "MARKDOWN":
    case "TEXT":
      return <FileText className={className} />;
    default:
      return <File className={className} />;
  }
}

function sourceKindLabel(kind: string): string {
  const labels: Record<string, string> = {
    PDF: "PDF",
    DOCX: "DOCX",
    TXT: "Text",
    MARKDOWN: "Markdown",
    TEXT: "Text",
    URL: "Web",
    YOUTUBE: "YouTube",
    AUDIO: "Audio",
    NOTE: "Notiz",
  };
  return labels[kind] ?? kind;
}

export function SourcesPanel({
  notebookId,
  sources,
  selectedIds,
  onToggle,
  onToggleAll,
  onOpenSource,
}: {
  notebookId: string;
  sources: WorkspaceSource[];
  selectedIds: string[];
  onToggle: (sourceId: string) => void;
  onToggleAll: (selected: boolean) => void;
  onOpenSource: (source: WorkspaceSource) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceSource | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const allSelected =
    sources.length > 0 && sources.every((source) => selectedIds.includes(source.id));
  const normalizedQuery = query.trim().toLowerCase();
  const filteredSources = normalizedQuery
    ? sources.filter((source) => source.title.toLowerCase().includes(normalizedQuery))
    : sources;

  function retry(source: WorkspaceSource) {
    setRetryingId(source.id);
    void fetch(`/api/sources/${source.id}/retry`, { method: "POST" })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Die Quelle konnte nicht erneut verarbeitet werden.");
        }
        toast.success("Verarbeitung neu gestartet");
        router.refresh();
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
      })
      .finally(() => setRetryingId(null));
  }

  function remove() {
    if (!deleteTarget) {
      return;
    }
    const target = deleteTarget;
    startTransition(async () => {
      const result = await deleteSource(target.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Quelle gelöscht");
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-sidebar/40">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-3">
        <div className="flex items-center gap-2">
          <Library className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Quellen</h2>
        </div>
        <div className="flex items-center gap-0.5">
          {sources.length > 0 ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Quellen durchsuchen"
                    onClick={() => {
                      setSearchOpen((open) => !open);
                      if (searchOpen) {
                        setQuery("");
                      }
                    }}
                  >
                    <Search className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Quellen durchsuchen</TooltipContent>
            </Tooltip>
          ) : null}
          <AddSourceDialog
            notebookId={notebookId}
            trigger={
              <Button size="icon-sm" variant="ghost" aria-label="Quelle hinzufügen">
                <Plus className="size-4" />
              </Button>
            }
          />
        </div>
      </header>

      {searchOpen && sources.length > 0 ? (
        <div className="absolute left-3 right-3 top-12 z-20">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 shadow-xl">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Quellen durchsuchen"
              aria-label="Quellen durchsuchen"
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

      {sources.length > 0 ? (
        <div className="flex items-center justify-between border-b border-border/60 px-3 py-1.5">
          <label
            htmlFor="select-all-sources"
            className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-foreground"
          >
            <Checkbox
              id="select-all-sources"
              checked={allSelected}
              onCheckedChange={(checked) => onToggleAll(checked === true)}
              aria-label="Alle Quellen auswählen"
            />
            Alle auswählen
          </label>
          <span className="text-[10px] text-muted-foreground">
            {selectedIds.length} von {sources.length} aktiv
          </span>
        </div>
      ) : null}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2">
        {sources.length === 0 ? (
          <div className="mt-4 px-3 py-6 text-center">
            <p className="text-sm font-medium">Noch keine Quellen</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Füge PDFs, Webseiten, YouTube-Videos, Audios oder Text hinzu.
            </p>
            <div className="mt-3">
              <AddSourceDialog
                notebookId={notebookId}
                trigger={
                  <Button size="sm" className="gap-1.5">
                    Erste Quelle hinzufügen
                  </Button>
                }
              />
            </div>
          </div>
        ) : null}

        {sources.length > 0 && filteredSources.length === 0 ? (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            Keine Quellen gefunden.
          </p>
        ) : null}

        <ul className="flex flex-col gap-0.5">
          {filteredSources.map((source) => {
            const isSelected = selectedIds.includes(source.id);
            const isProcessing = source.status === "PENDING" || source.status === "PROCESSING";
            return (
              <li key={source.id} className="group">
                <div className="flex items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-card/70">
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => onToggle(source.id)}
                    aria-label={`Quelle ${source.title} auswählen`}
                    className="size-3.5"
                  />
                  <span
                    data-slot="source-status-icon"
                    className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground"
                  >
                    {isProcessing ? (
                      <LoaderCircle className="size-3.5 animate-spin text-primary" />
                    ) : (
                      sourceIcon(source.kind)
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSource(source)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[13px] font-medium leading-snug text-foreground">
                      {source.title}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      {sourceKindLabel(source.kind)}
                      {source.status === "READY"
                        ? ` · ${source.wordCount.toLocaleString("de-DE")} Wörter`
                        : source.status === "ERROR"
                          ? " · Fehler"
                          : " · Wird verarbeitet …"}
                    </p>
                  </button>

                  {source.status === "ERROR" ? (
                    <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                  ) : null}

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-7 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 data-[popup-open]:opacity-100 max-sm:opacity-100"
                          aria-label="Quellen-Menü"
                        >
                          <MoreHorizontal className="size-3.5" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end">
                      {source.status === "ERROR" ? (
                        <DropdownMenuItem
                          onClick={() => retry(source)}
                          disabled={retryingId === source.id}
                        >
                          <RefreshCw className="size-4" />
                          Erneut verarbeiten
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem onClick={() => onOpenSource(source)}>
                        <FileText className="size-4" />
                        Öffnen
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setDeleteTarget(source)}
                      >
                        <Trash2 className="size-4" />
                        Löschen
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {source.status === "ERROR" && source.errorMessage ? (
                  <p className="mx-2 mb-2 pl-9 text-[10px] leading-relaxed text-destructive">
                    {source.errorMessage}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quelle löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{deleteTarget?.title}“ und die zugehörigen Textabschnitte werden entfernt. Zitate in
              bestehenden Antworten können danach nicht mehr geöffnet werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                remove();
              }}
              disabled={isPending}
            >
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
