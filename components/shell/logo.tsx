import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({ className, showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Image
        src="/android-chrome-192x192.png"
        alt={showText ? "" : "NotebookLM"}
        width={36}
        height={36}
        className="size-9 object-contain"
        priority
      />
      {showText ? (
        <span className="text-base font-semibold leading-none tracking-[-0.015em]">NotebookLM</span>
      ) : null}
    </span>
  );
}
