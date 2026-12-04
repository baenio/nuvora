import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({ className, showText = true }: { className?: string; showText?: boolean }) {
  if (!showText) {
    return (
      <Image
        src="/android-chrome-192x192.png"
        alt="Nuvora"
        width={36}
        height={36}
        className={cn("size-9 object-contain", className)}
        priority
      />
    );
  }

  return (
    <span className={cn("inline-flex items-center", className)}>
      <Image
        src="/nuvora-logotype.png"
        alt="Nuvora"
        width={1577}
        height={320}
        className="h-8 w-auto dark:hidden sm:h-9"
        priority
      />
      <Image
        src="/nuvora-logotype-dark.png"
        alt="Nuvora"
        width={1577}
        height={320}
        className="hidden h-8 w-auto dark:block sm:h-9"
        priority
      />
    </span>
  );
}
