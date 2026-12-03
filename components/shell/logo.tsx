import { NotebookText } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className, showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <NotebookText className="size-[18px]" strokeWidth={2} />
      </span>
      {showText ? (
        <span className="text-[15px] font-semibold tracking-[-0.015em]">NotebookLM</span>
      ) : null}
    </span>
  );
}
