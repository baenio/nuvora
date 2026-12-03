"use client";

import { LoaderCircle, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, null);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Button
        type="submit"
        name="intent"
        value="demo"
        size="lg"
        className="h-12 justify-start gap-3 rounded-xl px-4 text-left"
        disabled={isPending}
      >
        {isPending ? (
          <LoaderCircle className="size-5 animate-spin" />
        ) : (
          <Sparkles className="size-5" />
        )}
        <span className="flex flex-col items-start leading-tight">
          <span className="text-sm font-semibold">Demo-Konto verwenden</span>
          <span className="text-[11px] font-normal opacity-80">
            Vorbefülltes Beispiel-Notebook ausprobieren
          </span>
        </span>
      </Button>

      <Button
        type="submit"
        name="intent"
        value="anonymous"
        variant="outline"
        size="lg"
        className="h-12 justify-start gap-3 rounded-xl px-4 text-left"
        disabled={isPending}
      >
        <UserRound className="size-5" />
        <span className="flex flex-col items-start leading-tight">
          <span className="text-sm font-semibold">Anonym fortfahren</span>
          <span className="text-[11px] font-normal text-muted-foreground">
            Leerer Arbeitsbereich, Sitzung bleibt auf diesem Gerät
          </span>
        </span>
      </Button>

      {state && !state.ok ? (
        <p className="rounded-lg border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <p className="mt-2 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        Keine E-Mail, kein Passwort. Deine Sitzung wird über ein signiertes, httpOnly-Cookie
        geschützt und automatisch erneuert.
      </p>
    </form>
  );
}
