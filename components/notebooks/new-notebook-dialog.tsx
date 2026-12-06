"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createNotebook } from "@/app/actions/notebooks";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function NewNotebookDialog({
  trigger,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger?: React.ReactElement;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await createNotebook(title, description);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      setTitle("");
      setDescription("");
      toast.success("Notebook erstellt");
      router.push(`/notebooks/${result.id}`);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger render={trigger} />
      ) : controlledOpen === undefined ? (
        <DialogTrigger
          render={
            <Button size="sm" className="gap-1.5">
              <Plus className="size-4" />
              Neues Notebook
            </Button>
          }
        />
      ) : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Neues Notebook</DialogTitle>
          <DialogDescription>
            Gib deinem Projekt einen Namen. Quellen und Studio-Ausgaben kannst du anschließend
            hinzufügen.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="notebook-title">Titel</Label>
            <Input
              id="notebook-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="z. B. Recherche zum Klimawandel"
              maxLength={160}
              autoFocus
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="notebook-description">Beschreibung (optional)</Label>
            <Textarea
              id="notebook-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Worum geht es in diesem Notebook?"
              maxLength={600}
              className="min-h-20"
            />
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={isPending || title.trim().length === 0}>
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Notebook erstellen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
