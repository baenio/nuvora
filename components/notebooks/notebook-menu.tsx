"use client";

import { Link2, LoaderCircle, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createShareLink, deleteNotebook, renameNotebook } from "@/app/actions/notebooks";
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

export function NotebookMenu({
  notebookId,
  title,
  redirectAfterDelete = false,
  align = "end",
}: {
  notebookId: string;
  title: string;
  redirectAfterDelete?: boolean;
  align?: "start" | "end";
}) {
  const router = useRouter();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [nextTitle, setNextTitle] = useState(title);
  const [isPending, startTransition] = useTransition();

  function handleRename() {
    startTransition(async () => {
      const result = await renameNotebook(notebookId, nextTitle);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Notebook umbenannt");
      setRenameOpen(false);
      router.refresh();
    });
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteNotebook(notebookId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Notebook gelöscht");
      setDeleteOpen(false);
      if (redirectAfterDelete) {
        router.push("/notebooks");
      }
      router.refresh();
    });
  }

  function handleShare() {
    startTransition(async () => {
      const result = await createShareLink(notebookId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const url = `${window.location.origin}/share/${result.token}`;
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Freigabelink kopiert");
      } catch {
        toast.success("Freigabelink erstellt", { description: url });
      }
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Notebook-Menü"
            onClick={(event) => event.preventDefault()}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} onClick={(event) => event.stopPropagation()}>
          <DropdownMenuItem
            onSelect={() => {
              setNextTitle(title);
              setRenameOpen(true);
            }}
          >
            <Pencil className="size-4" />
            Umbenennen
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleShare}>
            <Link2 className="size-4" />
            Freigabelink kopieren
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setDeleteOpen(true)}
          >
            <Trash2 className="size-4" />
            Löschen
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Notebook umbenennen</DialogTitle>
            <DialogDescription>Der Inhalt bleibt unverändert.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`rename-${notebookId}`}>Titel</Label>
            <Input
              id={`rename-${notebookId}`}
              value={nextTitle}
              onChange={(event) => setNextTitle(event.target.value)}
              maxLength={160}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>
              Abbrechen
            </Button>
            <Button onClick={handleRename} disabled={isPending || nextTitle.trim().length === 0}>
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Notebook löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{title}“ und alle zugehörigen Quellen, Chats, Notizen und Studio-Ausgaben werden
              dauerhaft gelöscht. Das kann nicht rückgängig gemacht werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                handleDelete();
              }}
              disabled={isPending}
            >
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Endgültig löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
