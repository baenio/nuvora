"use client";

import {
  FilePlus2,
  LoaderCircle,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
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
import { relativeTime, truncate } from "@/lib/utils";

export function NotesPanel({ notebookId, notes }: { notebookId: string; notes: WorkspaceNote[] }) {
  const router = useRouter();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceNote | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceNote | null>(null);
  const [isPending, startTransition] = useTransition();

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
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {notes.length} {notes.length === 1 ? "Notiz" : "Notizen"}
        </p>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={openNew}>
          <Plus className="size-3.5" />
          Notiz
        </Button>
      </div>

      {notes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-4 text-center">
          <NotebookPen className="mx-auto mb-2 size-6 text-muted-foreground" />
          <p className="text-sm font-medium">Noch keine Notizen</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Halte Gedanken fest, hefte sie an oder mache daraus eine durchsuchbare Quelle.
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        {notes.map((note) => (
          <article
            key={note.id}
            className="group rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/25"
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => openEdit(note)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-1.5">
                  {note.pinned ? <Pin className="size-3 text-primary" /> : null}
                  <h3 className="truncate text-[13px] font-semibold">{note.title}</h3>
                </div>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] leading-relaxed text-muted-foreground">
                  {truncate(note.content, 240) || "Leere Notiz"}
                </p>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  {relativeTime(note.updatedAt)}
                </p>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className="size-7" aria-label="Notiz-Menü">
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => openEdit(note)}>
                    <Pencil className="size-4" />
                    Bearbeiten
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => togglePin(note)}>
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
                  <DropdownMenuItem onSelect={() => convert(note)}>
                    <FilePlus2 className="size-4" />
                    In Quelle umwandeln
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onSelect={() => setDeleteTarget(note)}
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
    </div>
  );
}
