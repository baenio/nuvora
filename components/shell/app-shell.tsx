"use client";

import { ChevronRight, LogOut, Menu, NotebookPen, Plus, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOutAction } from "@/app/actions/auth";
import { NewNotebookDialog } from "@/components/notebooks/new-notebook-dialog";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export type ShellNotebook = {
  id: string;
  title: string;
  emoji: string;
  sourceCount: number;
};

type AppShellProps = {
  user: { displayName: string; kind: string };
  notebooks: ShellNotebook[];
  children: React.ReactNode;
};

export function AppShell({ user, notebooks, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="flex min-h-dvh bg-background">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <SidebarContent
          user={user}
          notebooks={notebooks}
          pathname={pathname}
          onNavigate={() => undefined}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Menü öffnen">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0">
                <SidebarContent
                  user={user}
                  notebooks={notebooks}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>
            <Logo showText={false} />
            <span className="text-sm font-semibold">NotebookLM</span>
          </div>
          <ThemeToggle />
        </header>

        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

function SidebarContent({
  user,
  notebooks,
  pathname,
  onNavigate,
}: {
  user: { displayName: string; kind: string };
  notebooks: ShellNotebook[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <>
      <div className="flex h-16 items-center px-4">
        <Link href="/notebooks" onClick={onNavigate}>
          <Logo />
        </Link>
      </div>

      <div className="px-3">
        <NewNotebookDialog
          trigger={
            <Button className="w-full justify-start gap-2 rounded-xl" size="sm">
              <Plus className="size-4" />
              Neues Notebook
            </Button>
          }
        />
      </div>

      <div className="mt-6 flex items-center justify-between px-4 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        <span>Deine Notebooks</span>
        <span className="tabular-nums">{notebooks.length}</span>
      </div>

      <ScrollArea className="mt-2 min-h-0 flex-1 px-2">
        <nav className="flex flex-col gap-0.5 pb-4">
          {notebooks.length === 0 ? (
            <div className="mx-2 mt-2 rounded-xl border border-dashed border-border p-3 text-xs leading-relaxed text-muted-foreground">
              Noch kein Notebook. Erstelle dein erstes Projekt und füge Quellen hinzu.
            </div>
          ) : null}

          {notebooks.map((notebook) => {
            const href = `/notebooks/${notebook.id}`;
            const active = pathname === href;
            return (
              <Link
                key={notebook.id}
                href={href}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-card text-foreground shadow-sm ring-1 ring-border/70"
                    : "text-sidebar-foreground hover:bg-card/70",
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-sm">
                  {notebook.emoji || "📓"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium leading-tight">{notebook.title}</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground">
                    {notebook.sourceCount} {notebook.sourceCount === 1 ? "Quelle" : "Quellen"}
                  </span>
                </span>
                <ChevronRight
                  className={cn(
                    "size-3.5 text-muted-foreground transition-transform",
                    active && "translate-x-0.5",
                  )}
                />
              </Link>
            );
          })}
        </nav>
      </ScrollArea>

      <div className="border-t border-sidebar-border p-3">
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-card/70 px-2.5 py-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
            {user.kind === "DEMO" ? (
              <Sparkles className="size-4" />
            ) : (
              <UserRound className="size-4" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold">{user.displayName}</span>
            <span className="block text-[10px] text-muted-foreground">
              {user.kind === "DEMO" ? "Geteiltes Demo-Konto" : "Anonyme Sitzung"}
            </span>
          </span>
          {user.kind === "DEMO" ? <Badge variant="outline">Demo</Badge> : null}
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link
              href="/notebooks"
              onClick={onNavigate}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Alle Notebooks"
            >
              <NotebookPen className="size-4" />
            </Link>
          </div>
          <form action={signOutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="icon-sm"
              aria-label="Abmelden"
              title="Abmelden"
            >
              <LogOut className="size-4" />
            </Button>
          </form>
        </div>
      </div>
    </>
  );
}
