import { Notebook, NotebookText, Plus, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { NewNotebookDialog } from "@/components/notebooks/new-notebook-dialog";
import { NotebookCard } from "@/components/notebooks/notebook-card";
import { Button } from "@/components/ui/button";
import { requirePageUser } from "@/lib/auth/guards";
import { listNotebooks } from "@/lib/notebooks";

export const metadata: Metadata = {
  title: "Notebooks",
};

export default async function NotebooksPage() {
  const user = await requirePageUser();
  const notebooks = await listNotebooks(user);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <Notebook className="size-3.5" />
            Arbeitsbereich
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Deine Notebooks</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Sammle Quellen, stelle Fragen und erstelle Lernmaterialien. Alles bleibt mit deinem
            Konto verknüpft.
          </p>
        </div>
        <div className="lg:hidden">
          <NewNotebookDialog />
        </div>
      </div>

      {user.kind === "DEMO" ? (
        <div className="mt-6 flex max-w-2xl items-start gap-2 text-sm text-muted-foreground">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <p className="leading-relaxed">
            Du bist im Demo-Konto. Das Beispiel-Notebook enthält Quellen, eine Notiz und eine
            Studio-Übersicht. Du kannst alles ausprobieren und eigene Notebooks anlegen.
          </p>
        </div>
      ) : null}

      {notebooks.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary/8 text-primary">
            <NotebookText className="size-5" />
          </span>
          <h2 className="text-xl font-semibold">Dein erster Arbeitsbereich wartet</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Erstelle ein Notebook, lade PDFs, Webseiten oder Notizen hoch und stelle deine erste
            Frage an die Quellen.
          </p>
          <div className="mt-6">
            <NewNotebookDialog
              trigger={
                <Button size="lg" className="gap-2">
                  <Plus className="size-4" />
                  Erstes Notebook erstellen
                </Button>
              }
            />
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {notebooks.map((notebook) => (
            <NotebookCard
              key={notebook.id}
              notebook={{
                id: notebook.id,
                title: notebook.title,
                description: notebook.description,
                sourceCount: notebook._count.sources,
                updatedAt: notebook.updatedAt.toISOString(),
                shared: Boolean(notebook.shareToken),
              }}
            />
          ))}
        </div>
      )}
    </main>
  );
}
