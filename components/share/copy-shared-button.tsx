"use client";

import { CopyPlus, LoaderCircle } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { copySharedNotebook } from "@/app/actions/share";
import { Button } from "@/components/ui/button";

export function CopySharedButton({ shareToken }: { shareToken: string }) {
  const [isPending, startTransition] = useTransition();

  function copy() {
    startTransition(async () => {
      const result = await copySharedNotebook(shareToken);
      if (!result.ok) {
        toast.error(result.error);
      }
    });
  }

  return (
    <Button size="sm" className="gap-1.5" onClick={copy} disabled={isPending}>
      {isPending ? (
        <LoaderCircle className="size-3.5 animate-spin" />
      ) : (
        <CopyPlus className="size-3.5" />
      )}
      <span className="hidden sm:inline">In mein Konto kopieren</span>
      <span className="sm:hidden">Kopieren</span>
    </Button>
  );
}
