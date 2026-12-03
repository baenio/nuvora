"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "system", label: "Systemdesign", icon: Monitor },
  { value: "light", label: "Helles Design", icon: Sun },
  { value: "dark", label: "Dunkles Design", icon: Moon },
] as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <fieldset className="flex items-center gap-0.5 rounded-lg border border-border/80 bg-card/60 p-0.5">
      <legend className="sr-only">Design auswählen</legend>
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setTheme(option.value)}
            aria-label={option.label}
            title={option.label}
            aria-pressed={active}
            className={cn(
              "flex size-7 items-center justify-center rounded-md transition-colors",
              active
                ? "bg-secondary text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
          </button>
        );
      })}
    </fieldset>
  );
}
