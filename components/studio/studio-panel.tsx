"use client";

import {
  BookOpenCheck,
  BriefcaseBusiness,
  Check,
  Clock3,
  Copy,
  GraduationCap,
  ListTree,
  LoaderCircle,
  type LucideIcon,
  MessageCircleQuestion,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { deleteStudioOutput } from "@/app/actions/notebooks";
import type {
  WorkspaceAudio,
  WorkspaceDiscovery,
  WorkspaceNote,
  WorkspaceOutput,
} from "@/components/notebooks/types";
import { NotesPanel } from "@/components/notes/notes-panel";
import { AudioOverviewPanel } from "@/components/studio/audio-overview";
import { DiscoveryPanel } from "@/components/studio/discovery-panel";
import { MindMapPanel } from "@/components/studio/mind-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { MindMapData } from "@/lib/mindmap-schema";
import { STUDIO_DESCRIPTIONS, STUDIO_LABELS, STUDIO_ORDER } from "@/lib/studio-meta";
import { relativeTime } from "@/lib/utils";
import type { StudioKind } from "@/zenstack/models";

const STUDIO_ICONS: Record<StudioKind, LucideIcon> = {
  SUMMARY: Sparkles,
  STUDY_GUIDE: GraduationCap,
  FAQ: MessageCircleQuestion,
  TIMELINE: Clock3,
  BRIEFING: BriefcaseBusiness,
  TOC: ListTree,
};

export function StudioPanel({
  notebookId,
  outputs,
  audio,
  mindMap,
  discoveries,
  notes,
  readySources,
}: {
  notebookId: string;
  outputs: WorkspaceOutput[];
  audio: WorkspaceAudio[];
  mindMap: MindMapData | null;
  discoveries: WorkspaceDiscovery[];
  notes: WorkspaceNote[];
  readySources: number;
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState<StudioKind | null>(null);
  const [selected, setSelected] = useState<WorkspaceOutput | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function generate(kind: StudioKind) {
    if (generating) {
      return;
    }
    setGenerating(kind);
    try {
      const response = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notebookId, kind }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Die Studio-Ausgabe konnte nicht erstellt werden.";
        throw new Error(message);
      }
      toast.success(`${STUDIO_LABELS[kind]} erstellt`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
    } finally {
      setGenerating(null);
    }
  }

  function remove() {
    if (!selected) {
      return;
    }
    const target = selected;
    startTransition(async () => {
      const result = await deleteStudioOutput(target.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Studio-Ausgabe gelöscht");
      setSelected(null);
      router.refresh();
    });
  }

  async function copy() {
    if (!selected) {
      return;
    }
    try {
      await navigator.clipboard.writeText(selected.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Kopieren ist im Browser nicht erlaubt.");
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col border-border bg-sidebar/30">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-3">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Studio</h2>
        </div>
        <Badge variant="outline">{outputs.length} Ausgaben</Badge>
      </header>

      <Tabs defaultValue="studio" className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-border/70 px-2 py-2">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-0.5 bg-transparent p-0">
            <TabsTrigger value="studio" className="flex-none px-2 py-1 text-[11px]">
              Ausgaben
            </TabsTrigger>
            <TabsTrigger value="notes" className="flex-none px-2 py-1 text-[11px]">
              Notizen
            </TabsTrigger>
            <TabsTrigger value="audio" className="flex-none px-2 py-1 text-[11px]">
              Audio
            </TabsTrigger>
            <TabsTrigger value="mindmap" className="flex-none px-2 py-1 text-[11px]">
              Mindmap
            </TabsTrigger>
            <TabsTrigger value="discovery" className="flex-none px-2 py-1 text-[11px]">
              Entdecken
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
          <TabsContent value="studio" className="mt-0 flex flex-col gap-2">
            {readySources === 0 ? (
              <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                Füge mindestens eine fertig verarbeitete Quelle hinzu, um Studio-Ausgaben zu
                erstellen.
              </p>
            ) : null}

            {STUDIO_ORDER.map((kind) => {
              const output = outputs.find((entry) => entry.kind === kind);
              const Icon = STUDIO_ICONS[kind];
              const isGenerating = generating === kind;
              return (
                <article
                  key={kind}
                  className="rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/25"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-[13px] font-semibold">{STUDIO_LABELS[kind]}</h3>
                        {output ? <Badge variant="success">Erstellt</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                        {STUDIO_DESCRIPTIONS[kind]}
                      </p>
                      {output ? (
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          Aktualisiert {relativeTime(output.updatedAt)}
                        </p>
                      ) : null}
                      <div className="mt-2 flex items-center gap-1.5">
                        {output ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => setSelected(output)}
                          >
                            Öffnen
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant={output ? "ghost" : "default"}
                          className="h-7 gap-1 px-2 text-[11px]"
                          onClick={() => generate(kind)}
                          disabled={Boolean(generating) || readySources === 0}
                        >
                          {isGenerating ? (
                            <LoaderCircle className="size-3 animate-spin" />
                          ) : (
                            <RefreshCw className="size-3" />
                          )}
                          {output ? "Neu" : "Erstellen"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </TabsContent>

          <TabsContent value="notes" className="mt-0">
            <NotesPanel notebookId={notebookId} notes={notes} />
          </TabsContent>

          <TabsContent value="audio" className="mt-0">
            <AudioOverviewPanel
              notebookId={notebookId}
              audioList={audio}
              readySources={readySources}
            />
          </TabsContent>

          <TabsContent value="mindmap" className="mt-0">
            <MindMapPanel notebookId={notebookId} data={mindMap} readySources={readySources} />
          </TabsContent>

          <TabsContent value="discovery" className="mt-0">
            <DiscoveryPanel
              notebookId={notebookId}
              discoveries={discoveries}
              readySources={readySources}
            />
          </TabsContent>
        </div>
      </Tabs>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="flex h-[85dvh] max-w-3xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{selected ? STUDIO_LABELS[selected.kind] : ""}</Badge>
              {selected ? (
                <span className="text-[11px] text-muted-foreground">
                  {relativeTime(selected.updatedAt)}
                </span>
              ) : null}
            </div>
            <DialogTitle className="pr-8 text-xl">{selected?.title}</DialogTitle>
            <DialogDescription>
              Automatisch aus deinen Quellen erstellt. Prüfe wichtige Aussagen am Original.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="min-h-0 flex-1">
            <div className="chat-prose px-6 py-5">
              {selected ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{selected.content}</ReactMarkdown>
              ) : null}
            </div>
          </ScrollArea>

          <DialogFooter className="shrink-0 border-t border-border px-6 py-3">
            <Button
              variant="outline"
              className="gap-1.5"
              onClick={() => selected && void generate(selected.kind)}
              disabled={Boolean(generating)}
            >
              {generating ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Neu erstellen
            </Button>
            <Button variant="outline" className="gap-1.5" onClick={copy}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              Kopieren
            </Button>
            <Button variant="destructive" className="gap-1.5" onClick={remove} disabled={isPending}>
              <Trash2 className="size-4" />
              Löschen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
