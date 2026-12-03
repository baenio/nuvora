import { FileText, Link2 } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { NotebookMenu } from "./notebook-menu";

export type NotebookCardData = {
  id: string;
  title: string;
  description: string | null;
  emoji: string;
  sourceCount: number;
  updatedAt: string;
  shared: boolean;
};

export function NotebookCard({ notebook }: { notebook: NotebookCardData }) {
  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-card paper-shadow transition-all hover:-translate-y-0.5 hover:border-primary/30">
      <Link
        href={`/notebooks/${notebook.id}`}
        className="flex flex-1 flex-col gap-4 p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="flex size-12 items-center justify-center rounded-xl bg-secondary text-2xl">
            {notebook.emoji || "📓"}
          </span>
          {notebook.shared ? (
            <Badge variant="outline" className="gap-1">
              <Link2 className="size-3" />
              Geteilt
            </Badge>
          ) : null}
        </div>

        <div className="flex-1">
          <h3 className="line-clamp-2 text-base font-semibold leading-snug">{notebook.title}</h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {notebook.description ||
              "Noch keine Beschreibung. Öffne das Notebook und füge Quellen hinzu."}
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <FileText className="size-3.5" />
            {notebook.sourceCount} {notebook.sourceCount === 1 ? "Quelle" : "Quellen"}
          </span>
          <span aria-hidden>·</span>
          <span>{relativeTime(notebook.updatedAt)}</span>
        </div>
      </Link>

      <div className="absolute right-3 top-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100">
        <NotebookMenu notebookId={notebook.id} title={notebook.title} />
      </div>
    </div>
  );
}
