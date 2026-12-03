"use client";

import { LoaderCircle, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { bootstrapWorkspaceAction } from "@/app/actions/workspace";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";

export function BootstrapScreen() {
  const router = useRouter();
  const startedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setError(null);
    const result = await bootstrapWorkspaceAction();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.replace("/notebooks");
    router.refresh();
  }, [router]);

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;
    void start();
  }, [start]);

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--accent),transparent_55%),radial-gradient(ellipse_at_bottom,var(--secondary),transparent_60%)]" />
      <div className="pointer-events-none absolute inset-0 notebook-lines opacity-60" />

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        <Logo showText={false} className="scale-110" />
        <h1 className="mt-6 text-2xl font-semibold tracking-[-0.03em]">
          Arbeitsbereich wird vorbereitet
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Wir legen dein Beispiel-Notebook mit Quellen zu Essen und Trinken an.
        </p>

        <div className="mt-7 h-1 w-40 overflow-hidden rounded-full bg-border/70">
          <div className="h-full w-1/3 animate-bootstrap rounded-full bg-primary" />
        </div>

        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" />
          Quellen und Textabschnitte werden eingebettet …
        </div>

        {error ? (
          <div className="mt-8 flex w-full flex-col items-center gap-3 rounded-xl border border-destructive/25 bg-destructive/8 px-4 py-4">
            <p className="text-sm text-destructive">{error}</p>
            <Button size="sm" className="gap-1.5" onClick={() => void start()}>
              <RotateCcw className="size-3.5" />
              Erneut versuchen
            </Button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
