import { FileText, Link2, NotebookText } from "lucide-react";
import Link from "next/link";
import { relativeTime } from "@/lib/utils";
import { NotebookMenu } from "./notebook-menu";

export type NotebookCardData = {
  id: string;
  title: string;
  description: string | null;
  sourceCount: number;
  updatedAt: string;
  shared: boolean;
  shareToken: string | null;
};

export function NotebookCard({ notebook }: { notebook: NotebookCardData }) {
  return (
    <div className="group relative flex h-full flex-col rounded-xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/35">
      <Link
        href={`/notebooks/${notebook.id}`}
        className="flex flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary/8 text-primary">
          <NotebookText className="size-[18px]" strokeWidth={1.9} />
        </span>

        <h3 className="mt-3 line-clamp-1 text-[15px] font-semibold leading-snug">
          {notebook.title}
        </h3>
        <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-muted-foreground">
          {notebook.description || "Noch keine Beschreibung"}
        </p>

        <div className="mt-auto flex items-center gap-2 pt-4 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <FileText className="size-3" />
            {notebook.sourceCount} {notebook.sourceCount === 1 ? "Quelle" : "Quellen"}
          </span>
          <span aria-hidden>·</span>
          <span>{relativeTime(notebook.updatedAt)}</span>
          {notebook.shared ? (
            <>
              <span aria-hidden>·</span>
              <Link2 className="size-3" aria-label="Geteilt" />
            </>
          ) : null}
        </div>
      </Link>

      <div className="absolute right-2 top-2">
        <NotebookMenu
          notebookId={notebook.id}
          title={notebook.title}
          shareToken={notebook.shareToken}
        />
      </div>
    </div>
  );
}
