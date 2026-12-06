"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const ORDER = ["system", "dark", "light"] as const;

const LABELS = {
  system: "System",
  dark: "Dunkel",
  light: "Hell",
} as const;

const ICONS = {
  system: Monitor,
  dark: Moon,
  light: Sun,
} as const;

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  const current = ORDER.includes((theme ?? "system") as (typeof ORDER)[number])
    ? ((theme ?? "system") as (typeof ORDER)[number])
    : "system";
  const Icon = ICONS[current];
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setTheme(next)}
            aria-label={`Design: ${LABELS[current]}. Klicken für ${LABELS[next]}.`}
          >
            <Icon className="size-4" />
          </Button>
        }
      />
      <TooltipContent>
        Design: {LABELS[current]} → {LABELS[next]}
      </TooltipContent>
    </Tooltip>
  );
}
