import Link from "next/link";
import { Logo } from "@/components/shell/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          404
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.02em]">
          Diese Seite gibt es nicht
        </h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Vielleicht wurde das Notebook gelöscht oder der Freigabelink ist nicht mehr gültig.
        </p>
      </div>
      <Link href="/notebooks" className={buttonVariants()}>
        Zu deinen Notebooks
      </Link>
    </main>
  );
}
