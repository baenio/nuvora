"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <div>
        <h1 className="text-3xl font-semibold tracking-[-0.02em]">Etwas ist schiefgelaufen</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Die Seite konnte nicht vollständig geladen werden. Deine Daten sind sicher.
        </p>
        {error.digest ? (
          <p className="mt-2 text-[10px] text-muted-foreground">Fehlercode: {error.digest}</p>
        ) : null}
      </div>
      <Button onClick={reset} className="gap-2">
        <RotateCcw className="size-4" />
        Erneut versuchen
      </Button>
    </main>
  );
}
