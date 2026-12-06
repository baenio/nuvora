"use client";

import {
  FilePlus2,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createNote, deleteNote, noteToSource, updateNote } from "@/app/actions/notebooks";
import type { WorkspaceNote } from "@/components/notebooks/types";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { relativeTime, truncate } from "@/lib/utils";

export function NotesPanel({
  notebookId,
  notes,
  selectedIds,
  onToggle,
  onToggleAll,
}: {
  notebookId: string;
  notes: WorkspaceNote[];
  selectedIds: string[];
  onToggle: (noteId: string) => void;
  onToggleAll: (selected: boolean) => void;
}) {
  const router = useRouter();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceNote | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceNote | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const allSelected = notes.length > 0 && notes.every((note) => selectedIds.includes(note.id));
  const normalizedQuery = query.trim().toLowerCase();
  const filteredNotes = normalizedQuery
    ? notes.filter(
        (note) =>
          note.title.toLowerCase().includes(normalizedQuery) ||
          note.content.toLowerCase().includes(normalizedQuery),
      )
    : notes;

  function openNew() {
    setEditing(null);
    setTitle("");
    setContent("");
    setEditorOpen(true);
  }

  function openEdit(note: WorkspaceNote) {
    setEditing(note);
    setTitle(note.title);
    setContent(note.content);
    setEditorOpen(true);
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = editing
        ? await updateNote(editing.id, { title, content })
        : await createNote(notebookId, title, content);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(editing ? "Notiz gespeichert" : "Notiz erstellt");
      setEditorOpen(false);
      router.refresh();
    });
  }

  function togglePin(note: WorkspaceNote) {
    startTransition(async () => {
      const result = await updateNote(note.id, { pinned: !note.pinned });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  function remove() {
    if (!deleteTarget) {
      return;
    }
    const note = deleteTarget;
    startTransition(async () => {
      const result = await deleteNote(note.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Notiz gelöscht");
      setDeleteTarget(null);
      router.refresh();
    });
  }

  function convert(note: WorkspaceNote) {
    startTransition(async () => {
      const result = await noteToSource(note.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Notiz in Quelle umgewandelt");
      router.refresh();
    });
  }

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-sidebar/40">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-3">
        <div className="flex items-center gap-2">
          <StickyNote className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Notizen</h2>
        </div>
        <div className="flex items-center gap-0.5">
          {notes.length > 0 ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Notizen durchsuchen"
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
              <TooltipContent>Notizen durchsuchen</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Notiz hinzufügen"
                  onClick={openNew}
                >
                  <Plus className="size-4" />
                </Button>
              }
            />
            <TooltipContent>Notiz hinzufügen</TooltipContent>
          </Tooltip>
        </div>
      </header>

      {searchOpen && notes.length > 0 ? (
        <div className="absolute left-3 right-3 top-12 z-20">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 shadow-xl">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Notizen durchsuchen"
              aria-label="Notizen durchsuchen"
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

      {notes.length > 0 ? (
        <div className="flex items-center justify-between border-b border-border/60 px-3 py-1.5">
          <label
            htmlFor="select-all-notes"
            className="flex cursor-pointer items-center gap-2 text-[11px] text-muted-foreground"
          >
            <Checkbox
              id="select-all-notes"
              checked={allSelected}
              onCheckedChange={(checked) => onToggleAll(checked === true)}
              aria-label="Alle Notizen auswählen"
            />
            Alle auswählen
          </label>
          <span className="text-[10px] text-muted-foreground">
            {selectedIds.length} von {notes.length} aktiv
          </span>
        </div>
      ) : null}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2">
        {notes.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <StickyNote className="mx-auto mb-2 size-5 text-muted-foreground" />
            <p className="text-sm font-medium">Noch keine Notizen</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Halte Gedanken fest, hefte sie an oder mache daraus eine durchsuchbare Quelle.
            </p>
          </div>
        ) : null}

        {notes.length > 0 && filteredNotes.length === 0 ? (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            Keine Notizen gefunden.
          </p>
        ) : null}

        <div className="flex flex-col gap-0.5">
          {filteredNotes.map((note) => (
            <article key={note.id} className="group">
              <div className="flex items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-card/70">
                <Checkbox
                  checked={selectedIds.includes(note.id)}
                  onCheckedChange={() => onToggle(note.id)}
                  aria-label={`Notiz ${note.title} auswählen`}
                  className="size-3.5"
                />
                <button
                  type="button"
                  onClick={() => openEdit(note)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="flex items-center gap-1 truncate text-[13px] font-medium leading-snug">
                    {note.pinned ? <Pin className="size-3 shrink-0 text-primary" /> : null}
                    {note.title}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-[10px] text-muted-foreground">
                    {truncate(note.content, 90) || "Leere Notiz"} · {relativeTime(note.updatedAt)}
                  </p>
                </button>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="size-7 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 data-[popup-open]:opacity-100 max-sm:opacity-100"
                        aria-label="Notiz-Menü"
                      >
                        <MoreHorizontal className="size-3.5" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => openEdit(note)}>
                      <Pencil className="size-4" />
                      Bearbeiten
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => togglePin(note)}>
                      {note.pinned ? (
                        <>
                          <PinOff className="size-4" />
                          Anheftung lösen
                        </>
                      ) : (
                        <>
                          <Pin className="size-4" />
                          Anheften
                        </>
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => convert(note)}>
                      <FilePlus2 className="size-4" />
                      In Quelle umwandeln
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDeleteTarget(note)}
                    >
                      <Trash2 className="size-4" />
                      Löschen
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </article>
          ))}
        </div>
      </div>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Notiz bearbeiten" : "Neue Notiz"}</DialogTitle>
            <DialogDescription>
              Notizen sind nur für dich sichtbar und können in eine Quelle umgewandelt werden.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="note-title">Titel</Label>
              <Input
                id="note-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                required
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="note-content">Inhalt</Label>
              <Textarea
                id="note-content"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                className="min-h-40"
                maxLength={100_000}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
                Abbrechen
              </Button>
              <Button type="submit" disabled={isPending || title.trim().length === 0}>
                {isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
                Speichern
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Notiz löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{deleteTarget?.title}“ wird dauerhaft entfernt.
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
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
