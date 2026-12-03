import { BookOpenText } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="relative flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <BookOpenText className="size-[18px]" strokeWidth={2.1} />
        <span className="absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-background bg-amber-400" />
      </span>
      {showText ? (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight">NotebookLM</span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Quellen verstehen
          </span>
        </span>
      ) : null}
    </span>
  );
}
