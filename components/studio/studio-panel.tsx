"use client";

import {
  AlertCircle,
  AudioLines,
  BarChart3,
  FileText,
  Layers,
  ListChecks,
  LoaderCircle,
  type LucideIcon,
  Network,
  Plus,
  Presentation,
  Search,
  Sparkles,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { deleteStudioOutput } from "@/app/actions/notebooks";
import { ModelPicker } from "@/components/model-picker";
import { useModelSettings } from "@/components/model-settings-provider";
import type { WorkspaceArtifact } from "@/components/notebooks/types";
import { ArtifactViewer } from "@/components/studio/artifact-viewer";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ARTIFACT_DESCRIPTIONS,
  ARTIFACT_KINDS,
  ARTIFACT_LABELS,
  type ArtifactKind,
  type ArtifactOptions,
} from "@/lib/artifacts";
import { DEFAULT_SPEECH_VOICES, SPEECH_VOICES, type SpeechVoice } from "@/lib/models";
import { cn, relativeTime } from "@/lib/utils";
import type { StudioKind } from "@/zenstack/models";

const suggestionsResponseSchema = z.object({
  suggestions: z.array(z.string().trim().min(1).max(160)).length(3),
});

const ICONS: Record<ArtifactKind, LucideIcon> = {
  AUDIO_OVERVIEW: AudioLines,
  SLIDE_DECK: Presentation,
  VIDEO_OVERVIEW: Video,
  MIND_MAP: Network,
  REPORT: FileText,
  FLASHCARDS: Layers,
  QUIZ: ListChecks,
  INFOGRAPHIC: BarChart3,
};

type KindFields = {
  formats?: string[];
  counts?: number[];
  difficulties?: Array<NonNullable<ArtifactOptions["difficulty"]>>;
  styles?: string[];
};

const FIELDS: Record<ArtifactKind, KindFields> = {
  AUDIO_OVERVIEW: {
    formats: ["Diskussion", "Kurzüberblick", "Kritische Einordnung"],
  },
  SLIDE_DECK: {
    formats: ["Präsentation", "Lernfolien"],
    counts: [5, 8, 12],
  },
  VIDEO_OVERVIEW: {
    formats: ["Erklärend", "Dokumentarisch", "Kurz und prägnant"],
  },
  MIND_MAP: {
    formats: ["Themenübersicht", "Detaillierte Karte"],
  },
  REPORT: {
    formats: ["Überblick", "Lernleitfaden", "FAQ"],
  },
  FLASHCARDS: {
    counts: [8, 12, 16],
    difficulties: ["Leicht", "Mittel", "Schwer"],
  },
  QUIZ: {
    counts: [5, 8, 10],
    difficulties: ["Leicht", "Mittel", "Schwer"],
  },
  INFOGRAPHIC: {
    formats: ["Hochformat", "Querformat"],
    styles: ["Minimalistisch", "Farbig"],
  },
};

const DEFAULT_OPTIONS: ArtifactOptions = {
  focus: "",
  length: "standard",
};

function toArtifactKind(kind: StudioKind): ArtifactKind | null {
  return (ARTIFACT_KINDS as readonly string[]).includes(kind) ? (kind as ArtifactKind) : null;
}

export function StudioPanel({
  notebookId,
  artifacts,
  selectedSourceIds,
  selectedNoteIds,
}: {
  notebookId: string;
  artifacts: WorkspaceArtifact[];
  selectedSourceIds: string[];
  selectedNoteIds: string[];
}) {
  const router = useRouter();
  const { settings: modelSettings, setModel } = useModelSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [configKind, setConfigKind] = useState<ArtifactKind | null>(null);
  const [options, setOptions] = useState<ArtifactOptions>(DEFAULT_OPTIONS);
  const [hostVoice, setHostVoice] = useState<SpeechVoice>(DEFAULT_SPEECH_VOICES.host);
  const [expertVoice, setExpertVoice] = useState<SpeechVoice>(DEFAULT_SPEECH_VOICES.expert);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [optimistic, setOptimistic] = useState<WorkspaceArtifact[]>([]);
  const [viewer, setViewer] = useState<{
    artifact: WorkspaceArtifact;
    kind: ArtifactKind;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectionCount = selectedSourceIds.length + selectedNoteIds.length;
  const allArtifacts = [
    ...optimistic.filter((entry) => !artifacts.some((artifact) => artifact.id === entry.id)),
    ...artifacts,
  ];
  const normalizedQuery = query.trim().toLowerCase();
  const visibleArtifacts = artifacts
    .map((artifact) => ({ artifact, kind: toArtifactKind(artifact.kind) }))
    .filter(
      (entry): entry is { artifact: WorkspaceArtifact; kind: ArtifactKind } => entry.kind !== null,
    )
    .filter(({ artifact, kind }) => {
      if (!normalizedQuery) {
        return true;
      }
      return (
        artifact.title.toLowerCase().includes(normalizedQuery) ||
        ARTIFACT_LABELS[kind].toLowerCase().includes(normalizedQuery)
      );
    });

  const selectionKey = `${selectedSourceIds.join(",")}|${selectedNoteIds.join(",")}`;

  useEffect(() => {
    if (!configKind || selectionCount === 0) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }

    const controller = new AbortController();
    setSuggestions([]);
    setSuggestionsLoading(true);

    void (async () => {
      try {
        const response = await fetch("/api/studio/suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notebookId,
            kind: configKind,
            sourceIds: selectedSourceIds,
            noteIds: selectedNoteIds,
            model: modelSettings.studio,
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          return;
        }
        const payload: unknown = await response.json();
        const parsed = suggestionsResponseSchema.safeParse(payload);
        if (!controller.signal.aborted && parsed.success) {
          setSuggestions(parsed.data.suggestions);
        }
      } catch {
        // Suggestions are optional.
      } finally {
        if (!controller.signal.aborted) {
          setSuggestionsLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [configKind, modelSettings.studio, notebookId, selectionCount, selectionKey]);

  function openConfig(kind: ArtifactKind) {
    const fields = FIELDS[kind];
    setOptions({
      ...DEFAULT_OPTIONS,
      format: fields.formats?.[0],
      count: fields.counts?.[0],
      difficulty: fields.difficulties?.[0],
      style: fields.styles?.[0],
    });
    setConfigKind(kind);
  }

  async function create() {
    if (!configKind) {
      return;
    }
    if (selectionCount === 0) {
      toast.error("Wähle mindestens eine Quelle oder Notiz aus.");
      return;
    }

    setCreating(true);
    try {
      const response = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notebookId,
          kind: configKind,
          sourceIds: selectedSourceIds,
          noteIds: selectedNoteIds,
          options,
          model: modelSettings.studio,
          speechModel: modelSettings.speech,
          videoModel: modelSettings.video,
          hostVoice,
          expertVoice,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Die Ausgabe konnte nicht gestartet werden.";
        throw new Error(message);
      }

      const artifactPayload =
        payload &&
        typeof payload === "object" &&
        "artifact" in payload &&
        payload.artifact &&
        typeof payload.artifact === "object" &&
        "id" in payload.artifact &&
        typeof payload.artifact.id === "string"
          ? (payload.artifact as { id: string })
          : null;

      if (artifactPayload) {
        const now = new Date().toISOString();
        setOptimistic((previous) => [
          ...previous,
          {
            id: artifactPayload.id,
            kind: configKind,
            status: "GENERATING",
            title: ARTIFACT_LABELS[configKind],
            content: "",
            data: null,
            mediaUrl: null,
            mimeType: null,
            error: null,
            createdAt: now,
            updatedAt: now,
          },
        ]);
      }

      toast.success(`${ARTIFACT_LABELS[configKind]} wird erstellt`);
      setConfigKind(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
    } finally {
      setCreating(false);
    }
  }

  function remove(artifact: WorkspaceArtifact) {
    startTransition(async () => {
      const result = await deleteStudioOutput(artifact.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Ausgabe gelöscht");
      router.refresh();
    });
  }

  const fields = configKind ? FIELDS[configKind] : null;

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-sidebar/30">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Studio</h2>
        </div>
        <div className="flex items-center gap-0.5">
          {allArtifacts.length > 0 ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Studio durchsuchen"
                    onClick={() => {
                      setSearchOpen((open) => !open);
                      if (searchOpen) {
                        setQuery("");
                      }
                    }}
                  >
                    <Search className="size-4" />
                  </Button>
                }
              />
              <TooltipContent>Studio durchsuchen</TooltipContent>
            </Tooltip>
          ) : null}
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              render={
                <Button size="icon-sm" variant="ghost" aria-label="Ausgabe erstellen">
                  <Plus className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>Was möchtest du erstellen?</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {ARTIFACT_KINDS.map((kind) => {
                const Icon = ICONS[kind];
                return (
                  <DropdownMenuItem
                    key={kind}
                    onClick={() => openConfig(kind)}
                    className="gap-2.5 py-2"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium">{ARTIFACT_LABELS[kind]}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {ARTIFACT_DESCRIPTIONS[kind]}
                      </span>
                    </span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {searchOpen && allArtifacts.length > 0 ? (
        <div className="absolute left-3 right-3 top-12 z-20">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 shadow-xl">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Studio durchsuchen"
              aria-label="Studio durchsuchen"
              className="h-7 border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0"
            />
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setQuery("");
              }}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Suche schließen"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2">
        {visibleArtifacts.length === 0 && allArtifacts.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <Sparkles className="mx-auto mb-2 size-5 text-muted-foreground" />
            <p className="text-sm font-medium">Noch nichts erstellt</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Erstelle Audio-Dialoge, Folien, Kurzvideos, Karten, Quizze und mehr aus deinen Quellen
              und Notizen.
            </p>
            <Button size="sm" className="mt-3 gap-1.5" onClick={() => setMenuOpen(true)}>
              <Plus className="size-3.5" />
              Etwas erstellen
            </Button>
          </div>
        ) : null}

        {allArtifacts.length > 0 && visibleArtifacts.length === 0 ? (
          <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
            Nichts gefunden.
          </p>
        ) : null}

        <div className="flex flex-col gap-1">
          {visibleArtifacts.map(({ artifact, kind }) => {
            const Icon = ICONS[kind];
            const ready = artifact.status === "READY";
            const busy = artifact.status === "GENERATING" || artifact.status === "PENDING";
            return (
              <article key={artifact.id} className="group">
                <div className="flex items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-card/70">
                  <button
                    type="button"
                    onClick={() => ready && setViewer({ artifact, kind })}
                    disabled={!ready}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-default"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/8 text-primary">
                      {busy ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Icon className="size-3.5" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">
                        {artifact.title}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                        {ARTIFACT_LABELS[kind]}
                        <span aria-hidden>·</span>
                        {busy
                          ? "Wird erstellt …"
                          : artifact.status === "ERROR"
                            ? "Fehler"
                            : relativeTime(artifact.createdAt)}
                      </span>
                    </span>
                    {artifact.status === "ERROR" ? (
                      <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                    ) : null}
                  </button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-7 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive data-[state=open]:opacity-100 max-sm:opacity-100"
                    onClick={() => remove(artifact)}
                    disabled={isPending}
                    aria-label="Ausgabe löschen"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
                {artifact.status === "ERROR" && artifact.error ? (
                  <p className="mx-2 mb-2 pl-9 text-[10px] leading-relaxed text-destructive">
                    {artifact.error}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>

      <Dialog open={Boolean(configKind)} onOpenChange={(open) => !open && setConfigKind(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {configKind ? `${ARTIFACT_LABELS[configKind]} erstellen` : ""}
            </DialogTitle>
            <DialogDescription>
              Passe die Ausgabe an. {selectionCount} Quellen und Notizen sind ausgewählt.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="artifact-focus">Worum soll es gehen?</Label>
              <Textarea
                id="artifact-focus"
                value={options.focus ?? ""}
                onChange={(event) =>
                  setOptions((previous) => ({ ...previous, focus: event.target.value }))
                }
                placeholder="Optionaler Schwerpunkt, z. B. die wichtigsten Kontroversen …"
                className="min-h-20"
                maxLength={500}
              />
              {suggestionsLoading || suggestions.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Vorschläge aus deinen Quellen
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestionsLoading
                      ? [0, 1, 2].map((index) => (
                          <span
                            key={index}
                            className="h-7 w-36 animate-pulse rounded-full bg-muted"
                          />
                        ))
                      : suggestions.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() =>
                              setOptions((previous) => ({ ...previous, focus: suggestion }))
                            }
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-left text-[11px] transition-colors",
                              options.focus === suggestion
                                ? "border-primary/40 bg-primary/8 text-primary"
                                : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground",
                            )}
                          >
                            {suggestion}
                          </button>
                        ))}
                  </div>
                </div>
              ) : null}
            </div>

            <ModelPicker
              task="studio"
              value={modelSettings.studio}
              onChange={(value) => setModel("studio", value)}
              label="Studio-Modell"
            />

            {configKind === "AUDIO_OVERVIEW" ? (
              <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/30 p-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium">Stimme Moderation</span>
                  <Select
                    value={hostVoice}
                    onValueChange={(next) => {
                      if (typeof next === "string") {
                        setHostVoice(next as SpeechVoice);
                      }
                    }}
                    items={SPEECH_VOICES.map((voice) => ({
                      label: voice.label,
                      value: voice.id,
                    }))}
                  >
                    <SelectTrigger id="host-voice" aria-label="Stimme Moderation" className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start">
                      {SPEECH_VOICES.map((voice) => (
                        <SelectItem key={voice.id} value={voice.id}>
                          {voice.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium">Stimme Experte</span>
                  <Select
                    value={expertVoice}
                    onValueChange={(next) => {
                      if (typeof next === "string") {
                        setExpertVoice(next as SpeechVoice);
                      }
                    }}
                    items={SPEECH_VOICES.map((voice) => ({
                      label: voice.label,
                      value: voice.id,
                    }))}
                  >
                    <SelectTrigger id="expert-voice" aria-label="Stimme Experte" className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start">
                      {SPEECH_VOICES.map((voice) => (
                        <SelectItem key={voice.id} value={voice.id}>
                          {voice.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-[10px] leading-relaxed text-muted-foreground sm:col-span-2">
                  Zwei Stimmen über OpenAI TTS. Sprecherrollen werden nicht vorgelesen.
                </p>
              </div>
            ) : null}

            {configKind === "VIDEO_OVERVIEW" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <ModelPicker
                  task="video"
                  value={modelSettings.video}
                  onChange={(value) => setModel("video", value)}
                  label="Video-Modell"
                />
                <ModelPicker
                  task="speech"
                  value={modelSettings.speech}
                  onChange={(value) => setModel("speech", value)}
                  label="Sprachausgabe (Fallback)"
                />
                <p className="text-[10px] leading-relaxed text-muted-foreground sm:col-span-2">
                  KI-Video über das AI Gateway. Bei zu geringem Guthaben wird der Film aus Folien
                  und der gewählten Sprachausgabe gerendert.
                </p>
              </div>
            ) : null}

            <OptionGroup
              label="Umfang"
              options={[
                { value: "short", label: "Kurz" },
                { value: "standard", label: "Standard" },
                { value: "long", label: "Ausführlich" },
              ]}
              value={options.length ?? "standard"}
              onChange={(value) =>
                setOptions((previous) => ({
                  ...previous,
                  length: value as NonNullable<ArtifactOptions["length"]>,
                }))
              }
            />

            {fields?.formats ? (
              <OptionGroup
                label="Format"
                options={fields.formats.map((value) => ({ value, label: value }))}
                value={options.format ?? fields.formats[0] ?? ""}
                onChange={(value) => setOptions((previous) => ({ ...previous, format: value }))}
              />
            ) : null}

            {fields?.counts ? (
              <OptionGroup
                label="Anzahl"
                options={fields.counts.map((value) => ({
                  value: String(value),
                  label: String(value),
                }))}
                value={String(options.count ?? fields.counts[0] ?? "")}
                onChange={(value) =>
                  setOptions((previous) => ({
                    ...previous,
                    count: Number.parseInt(value, 10),
                  }))
                }
              />
            ) : null}

            {fields?.difficulties ? (
              <OptionGroup
                label="Schwierigkeit"
                options={fields.difficulties.map((value) => ({ value, label: value }))}
                value={options.difficulty ?? fields.difficulties[0] ?? ""}
                onChange={(value) =>
                  setOptions((previous) => ({
                    ...previous,
                    difficulty: value as NonNullable<ArtifactOptions["difficulty"]>,
                  }))
                }
              />
            ) : null}

            {fields?.styles ? (
              <OptionGroup
                label="Stil"
                options={fields.styles.map((value) => ({ value, label: value }))}
                value={options.style ?? fields.styles[0] ?? ""}
                onChange={(value) => setOptions((previous) => ({ ...previous, style: value }))}
              />
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfigKind(null)}>
              Abbrechen
            </Button>
            <Button onClick={() => void create()} disabled={creating || selectionCount === 0}>
              {creating ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Erstellen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ArtifactViewer
        artifact={viewer?.artifact ?? null}
        kind={viewer?.kind ?? null}
        open={Boolean(viewer)}
        onOpenChange={(open) => !open && setViewer(null)}
      />
    </section>
  );
}

function OptionGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs transition-colors",
              value === option.value
                ? "border-primary/40 bg-primary/8 font-medium text-primary"
                : "border-border text-muted-foreground hover:bg-secondary",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
