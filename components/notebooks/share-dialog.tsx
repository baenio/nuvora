"use client";

import { Check, Copy, Link2, LoaderCircle, Share2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { createShareLink, revokeShareLink } from "@/app/actions/notebooks";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function ShareDialog({
  notebookId,
  initialToken,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: {
  notebookId: string;
  initialToken: string | null;
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [token, setToken] = useState(initialToken);
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) {
      return;
    }
    setUrl(token ? `${window.location.origin}/share/${token}` : "");
  }, [open, token]);

  function create() {
    startTransition(async () => {
      const result = await createShareLink(notebookId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setToken(result.token);
      setUrl(`${window.location.origin}/share/${result.token}`);
      toast.success("Freigabelink erstellt");
      router.refresh();
    });
  }

  function revoke() {
    startTransition(async () => {
      const result = await revokeShareLink(notebookId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setToken(null);
      setUrl("");
      toast.success("Freigabe deaktiviert");
      router.refresh();
    });
  }

  async function copy() {
    if (!url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Kopieren ist im Browser nicht erlaubt.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger render={trigger} />
      ) : controlledOpen === undefined ? (
        <DialogTrigger
          render={
            <Button variant="outline" size="sm" className="gap-1.5">
              <Share2 className="size-3.5" />
              Teilen
            </Button>
          }
        />
      ) : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Notebook teilen</DialogTitle>
          <DialogDescription>
            Der Link ist schreibgeschützt. Personen ohne Konto können Quellen und
            Studio-Zusammenfassungen lesen, aber nichts verändern.
          </DialogDescription>
        </DialogHeader>

        {token ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Input
                value={url}
                readOnly
                className="font-mono text-xs"
                onFocus={(e) => e.target.select()}
              />
              <Button size="icon" variant="outline" onClick={copy} aria-label="Link kopieren">
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Jede Person mit diesem Link kann das Notebook lesen. Du kannst den Link jederzeit
              deaktivieren.
            </p>
            <div className="flex justify-between gap-2">
              <Button
                variant="ghost"
                className="gap-1.5 text-destructive hover:text-destructive"
                onClick={revoke}
                disabled={isPending}
              >
                <Trash2 className="size-4" />
                Freigabe deaktivieren
              </Button>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Schließen
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              <Link2 className="mb-2 size-5 text-primary" />
              Noch kein Freigabelink. Erstelle einen schreibgeschützten Link, der ohne Anmeldung
              funktioniert.
            </div>
            <Button onClick={create} disabled={isPending} className="gap-2">
              {isPending ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Link2 className="size-4" />
              )}
              Freigabelink erstellen
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
