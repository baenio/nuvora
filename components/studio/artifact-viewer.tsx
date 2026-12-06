"use client";

import { ChevronLeft, ChevronRight, Download, LoaderCircle, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import type { ZodType } from "zod";
import type { WorkspaceArtifact } from "@/components/notebooks/types";
import { MindMapGraph } from "@/components/studio/mind-map-graph";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ARTIFACT_LABELS,
  type ArtifactKind,
  audioOverviewSchema,
  flashcardsSchema,
  infographicSchema,
  quizSchema,
  slideDeckSchema,
  videoOverviewSchema,
} from "@/lib/artifacts";
import { mindMapDataSchema } from "@/lib/mindmap-schema";
import { cn } from "@/lib/utils";
import { renderVideoToMp4 } from "@/lib/video-export";

export function ArtifactViewer({
  artifact,
  kind,
  open,
  onOpenChange,
}: {
  artifact: WorkspaceArtifact | null;
  kind: ArtifactKind | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!artifact || !kind) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[88dvh] max-w-7xl flex-col gap-0 overflow-hidden p-0 sm:max-w-7xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{ARTIFACT_LABELS[kind]}</Badge>
            <span className="text-[11px] text-muted-foreground">Studio-Ausgabe</span>
          </div>
          <DialogTitle className="pr-8 text-xl">{artifact.title}</DialogTitle>
          <DialogDescription>Aus den ausgewählten Quellen und Notizen erstellt.</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <ArtifactContent artifact={artifact} kind={kind} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ArtifactContent({ artifact, kind }: { artifact: WorkspaceArtifact; kind: ArtifactKind }) {
  if (artifact.status === "ERROR") {
    return (
      <div className="rounded-xl bg-destructive/8 px-4 py-3 text-sm text-destructive">
        {artifact.error ?? "Diese Ausgabe konnte nicht erstellt werden."}
      </div>
    );
  }

  if (artifact.status !== "READY") {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Diese Ausgabe wird noch erstellt.
      </p>
    );
  }

  if (kind === "REPORT") {
    return (
      <div className="chat-prose">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{artifact.content}</ReactMarkdown>
      </div>
    );
  }

  if (kind === "AUDIO_OVERVIEW") {
    const script = parseData(audioOverviewSchema, artifact.data);
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <audio
            controls
            preload="auto"
            src={`/api/studio/${artifact.id}/media`}
            className="w-full"
          >
            <track kind="captions" />
          </audio>
        </div>
        {script.success ? (
          <div className="flex flex-col gap-1">
            {script.data.lines.map((line, index) => (
              <div key={`${artifact.id}-${index}`} className="flex gap-2 rounded-lg px-2 py-1.5">
                <span
                  className={cn(
                    "mt-0.5 w-20 shrink-0 text-[9px] font-semibold uppercase tracking-wide",
                    line.speaker === "host" ? "text-primary" : "text-amber-600 dark:text-amber-400",
                  )}
                >
                  {line.speaker === "host" ? "Moderation" : "Experte"}
                </span>
                <span className="text-sm leading-relaxed text-muted-foreground">{line.text}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (kind === "VIDEO_OVERVIEW") {
    if (artifact.mimeType?.startsWith("video/")) {
      return (
        <GeneratedVideo
          artifactId={artifact.id}
          title={artifact.title}
          mimeType={artifact.mimeType}
        />
      );
    }
    const video = parseData(videoOverviewSchema, artifact.data);
    if (!video.success) {
      return <InvalidData />;
    }
    return (
      <VideoViewer
        artifactId={artifact.id}
        title={video.data.title}
        slides={video.data.slides}
        mediaUrl={`/api/studio/${artifact.id}/media`}
        fallbackReason={readVideoFallback(artifact.data)}
      />
    );
  }

  if (kind === "SLIDE_DECK") {
    const deck = parseData(slideDeckSchema, artifact.data);
    if (!deck.success) {
      return <InvalidData />;
    }
    return <SlideViewer title={deck.data.title} slides={deck.data.slides} />;
  }

  if (kind === "MIND_MAP") {
    const map = parseData(mindMapDataSchema, artifact.data);
    if (!map.success) {
      return <InvalidData />;
    }
    return <MindMapGraph data={map.data} />;
  }

  if (kind === "FLASHCARDS") {
    const cards = parseData(flashcardsSchema, artifact.data);
    if (!cards.success) {
      return <InvalidData />;
    }
    return <FlashcardViewer cards={cards.data.cards} />;
  }

  if (kind === "QUIZ") {
    const quiz = parseData(quizSchema, artifact.data);
    if (!quiz.success) {
      return <InvalidData />;
    }
    return <QuizViewer questions={quiz.data.questions} />;
  }

  if (kind === "INFOGRAPHIC") {
    const infographic = parseData(infographicSchema, artifact.data);
    if (!infographic.success) {
      return <InvalidData />;
    }
    return <InfographicViewer data={infographic.data} />;
  }

  return <InvalidData />;
}

function parseData<T>(schema: ZodType<T>, raw: string | null) {
  if (!raw) {
    return { success: false as const };
  }
  try {
    return schema.safeParse(JSON.parse(raw));
  } catch {
    return { success: false as const };
  }
}

function readVideoFallback(raw: string | null): string | null {
  if (!raw) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === "object" &&
      "videoFallback" in value &&
      value.videoFallback === true
    ) {
      const reason =
        "videoFallbackReason" in value && typeof value.videoFallbackReason === "string"
          ? value.videoFallbackReason
          : null;
      return reason ?? "Das KI-Video-Modell war nicht verfügbar.";
    }
  } catch {
    return null;
  }
  return null;
}

function InvalidData() {
  return (
    <p className="py-10 text-center text-sm text-muted-foreground">
      Die Ausgabe enthält keine darstellbaren Daten.
    </p>
  );
}

function SlideViewer({
  title,
  slides,
}: {
  title: string;
  slides: Array<{ title: string; bullets: string[] }>;
}) {
  const [index, setIndex] = useState(0);
  const slide = slides[index];

  if (!slide) {
    return <InvalidData />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex aspect-[16/9] flex-col justify-center rounded-2xl border border-border bg-gradient-to-br from-primary/10 via-card to-secondary p-8 sm:p-14">
        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.15em] text-muted-foreground">
          {title}
        </p>
        <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">{slide.title}</h2>
        <ul className="mt-5 flex flex-col gap-2">
          {slide.bullets.map((bullet) => (
            <li key={bullet} className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {bullet}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIndex((value) => Math.max(0, value - 1))}
          disabled={index === 0}
        >
          <ChevronLeft className="size-4" />
          Zurück
        </Button>
        <span className="text-xs text-muted-foreground">
          {index + 1} / {slides.length}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setIndex((value) => Math.min(slides.length - 1, value + 1))}
          disabled={index === slides.length - 1}
        >
          Weiter
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function GeneratedVideo({
  artifactId,
  title,
  mimeType,
}: {
  artifactId: string;
  title: string;
  mimeType: string;
}) {
  const source = `/api/studio/${artifactId}/media`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center rounded-2xl border border-border bg-black/90 p-2">
        <video controls playsInline preload="metadata" className="max-h-[68dvh] w-auto rounded-xl">
          <source src={source} type={mimeType} />
          <track kind="captions" />
        </video>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">{title} · KI-generiertes Video</p>
        <a
          href={source}
          download
          className={buttonVariants({ size: "sm", variant: "outline", className: "gap-1.5" })}
        >
          <Download className="size-3.5" />
          Video herunterladen
        </a>
      </div>
    </div>
  );
}

function VideoViewer({
  artifactId,
  title,
  slides,
  mediaUrl,
  fallbackReason,
}: {
  artifactId: string;
  title: string;
  slides: Array<{ title: string; bullets: string[] }>;
  mediaUrl: string;
  fallbackReason: string | null;
}) {
  const renderTokenRef = useRef(0);
  const objectUrlRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [renderError, setRenderError] = useState(false);

  async function createVideo() {
    const token = renderTokenRef.current + 1;
    renderTokenRef.current = token;
    setExporting(true);
    setExportProgress(0);
    setRenderError(false);
    try {
      const blob = await renderVideoToMp4({
        slides,
        audioUrl: mediaUrl,
        title,
        onProgress: (progress) => {
          if (renderTokenRef.current === token) {
            setExportProgress(progress);
          }
        },
      });
      if (!mountedRef.current || renderTokenRef.current !== token) {
        return;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      setRenderedUrl(url);
      toast.success("Das MP4-Video ist fertig.");
    } catch (error) {
      if (!mountedRef.current || renderTokenRef.current !== token) {
        return;
      }
      setRenderError(true);
      toast.error(
        error instanceof Error ? error.message : "Das Video konnte nicht erzeugt werden.",
      );
    } finally {
      if (mountedRef.current && renderTokenRef.current === token) {
        setExporting(false);
        setExportProgress(0);
      }
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    if (!startedRef.current) {
      startedRef.current = true;
      void createVideo();
    }
    return () => {
      mountedRef.current = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {fallbackReason ? (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
          {fallbackReason} Das fertige Video wird direkt abgespielt.
        </p>
      ) : null}
      {renderedUrl ? (
        <div className="flex justify-center rounded-2xl border border-border bg-black/90 p-2">
          <video
            controls
            playsInline
            autoPlay
            preload="metadata"
            src={renderedUrl}
            className="max-h-[68dvh] w-auto rounded-xl"
          >
            <track kind="captions" />
          </video>
        </div>
      ) : (
        <div className="mx-auto flex min-h-[420px] w-full max-w-md flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-gradient-to-br from-primary/10 via-card to-secondary p-8 text-center">
          {renderError ? (
            <>
              <p className="text-sm font-medium">Das Video konnte nicht erzeugt werden.</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Bitte versuche es erneut. Die Folien werden nur intern für das Video verwendet.
              </p>
            </>
          ) : (
            <>
              <LoaderCircle className="size-7 animate-spin text-primary" />
              <p className="text-sm font-medium">Video wird erzeugt</p>
              <p className="text-xs text-muted-foreground">
                {Math.round(exportProgress * 100)} % · {title}
              </p>
              <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width]"
                  style={{ width: `${Math.max(2, exportProgress * 100)}%` }}
                />
              </div>
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {renderedUrl
            ? "MP4-Video fertig"
            : renderError
              ? "Video-Export fehlgeschlagen"
              : "Video wird im Browser gerendert"}
        </p>
        {renderedUrl ? (
          <a
            href={renderedUrl}
            download={`nuvora-${artifactId}.mp4`}
            className={buttonVariants({
              size: "sm",
              variant: "outline",
              className: "gap-1.5",
            })}
          >
            <Download className="size-3.5" />
            MP4 herunterladen
          </a>
        ) : renderError ? (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => void createVideo()}
          >
            Erneut versuchen
          </Button>
        ) : (
          <span className="text-[11px] text-muted-foreground">
            {exporting ? `${Math.round(exportProgress * 100)} %` : ""}
          </span>
        )}
      </div>
    </div>
  );
}

function FlashcardViewer({ cards }: { cards: Array<{ front: string; back: string }> }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = cards[index];

  if (!card) {
    return <InvalidData />;
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        onClick={() => setFlipped((value) => !value)}
        className="flex min-h-64 w-full max-w-2xl flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-8 text-center shadow-sm transition-colors hover:border-primary/30"
      >
        <span className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted-foreground">
          {flipped ? "Antwort" : "Frage"} · {index + 1}/{cards.length}
        </span>
        <span className="text-xl font-medium leading-relaxed">
          {flipped ? card.back : card.front}
        </span>
        <span className="mt-2 text-[10px] text-muted-foreground">
          Klicken zum {flipped ? "Umdrehen" : "Auflösen"}
        </span>
      </button>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setIndex((value) => Math.max(0, value - 1));
            setFlipped(false);
          }}
          disabled={index === 0}
        >
          <ChevronLeft className="size-4" />
          Zurück
        </Button>
        <Button variant="outline" size="sm" onClick={() => setFlipped((value) => !value)}>
          <RotateCcw className="size-3.5" />
          Umdrehen
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setIndex((value) => Math.min(cards.length - 1, value + 1));
            setFlipped(false);
          }}
          disabled={index === cards.length - 1}
        >
          Weiter
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function QuizViewer({
  questions,
}: {
  questions: Array<{
    question: string;
    options: [string, string, string, string];
    answerIndex: number;
    explanation: string;
  }>;
}) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const answered = Object.keys(answers).length;
  const correct = questions.reduce(
    (total, question, index) => total + (answers[index] === question.answerIndex ? 1 : 0),
    0,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-2.5 text-xs text-muted-foreground">
        <span>
          {answered} von {questions.length} beantwortet
        </span>
        <span>{correct} richtig</span>
      </div>
      {questions.map((question, index) => {
        const selected = answers[index];
        return (
          <div key={question.question} className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm font-medium">
              {index + 1}. {question.question}
            </p>
            <div className="mt-3 grid gap-1.5">
              {question.options.map((option, optionIndex) => {
                const isSelected = selected === optionIndex;
                const isCorrect = optionIndex === question.answerIndex;
                const revealed = selected !== undefined;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [index]: optionIndex }))}
                    disabled={revealed}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                      isSelected && isCorrect
                        ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : isSelected
                          ? "border-destructive/40 bg-destructive/8 text-destructive"
                          : revealed && isCorrect
                            ? "border-emerald-500/40 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300"
                            : "border-border text-muted-foreground hover:bg-secondary",
                    )}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {selected !== undefined ? (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {question.explanation}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function InfographicViewer({
  data,
}: {
  data: {
    title: string;
    subtitle?: string;
    stats: Array<{ value: string; label: string }>;
    sections: Array<{ heading: string; text: string }>;
  };
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-gradient-to-br from-primary/10 via-card to-secondary p-6">
        <h2 className="text-2xl font-semibold tracking-[-0.02em]">{data.title}</h2>
        {data.subtitle ? (
          <p className="mt-1 text-sm text-muted-foreground">{data.subtitle}</p>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {data.stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-2xl font-semibold text-primary">{stat.value}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {data.sections.map((section) => (
          <div key={section.heading} className="rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold">{section.heading}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{section.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
