"use client";

import { ChevronsUpDown, LogOut, Monitor, Moon, Settings2, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef, useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const THEME_OPTIONS = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Hell", icon: Sun },
  { value: "dark", label: "Dunkel", icon: Moon },
] as const;

export function AccountMenu({ user }: { user: { displayName: string; kind: string } }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { theme, resolvedTheme, setTheme } = useTheme();
  const signOutFormRef = useRef<HTMLFormElement>(null);
  const isDark = resolvedTheme === "dark";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-lg px-1.5 py-2 text-left transition-colors hover:bg-card/70"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UserRound className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold">{user.displayName}</span>
              <span className="block text-[10px] text-muted-foreground">Anonyme Sitzung</span>
            </span>
            <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-56">
          <DropdownMenuLabel>Konto</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
            <Settings2 className="size-4" />
            Einstellungen
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            {isDark ? "Helles Design" : "Dunkles Design"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => signOutFormRef.current?.requestSubmit()}
          >
            <LogOut className="size-4" />
            Abmelden
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <form ref={signOutFormRef} action={signOutAction} className="hidden" />

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Einstellungen</DialogTitle>
            <DialogDescription>
              Darstellung und Informationen zu deiner anonymen Sitzung.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <section>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Darstellung</h3>
              <div className="grid grid-cols-3 gap-2">
                {THEME_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const active = theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTheme(option.value)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-xs transition-colors",
                        active
                          ? "border-primary/40 bg-primary/8 text-primary"
                          : "border-border text-muted-foreground hover:bg-secondary",
                      )}
                    >
                      <Icon className="size-4" />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Konto</h3>
              <div className="rounded-lg bg-muted/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <p className="font-medium text-foreground">Anonyme Sitzung</p>
                <p className="mt-1">
                  Dein Arbeitsbereich ist mit diesem Browser verknüpft. Beim Abmelden wird eine neue
                  Sitzung mit einem frischen Beispiel-Notebook angelegt.
                </p>
              </div>
            </section>
          </div>

          <DialogFooter>
            <Button type="button" onClick={() => setSettingsOpen(false)}>
              Schließen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
