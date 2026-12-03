"use client";

import {
  AudioLines,
  Headphones,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteAudioOverview } from "@/app/actions/notebooks";
import type { WorkspaceAudio } from "@/components/notebooks/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, relativeTime } from "@/lib/utils";

export function AudioOverviewPanel({
  notebookId,
  audioList,
  readySources,
}: {
  notebookId: string;
  audioList: WorkspaceAudio[];
  readySources: number;
}) {
  const router = useRouter();
  const [generating, setGenerating] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeLine, setActiveLine] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPending, startTransition] = useTransition();
  const audioRef = useRef<HTMLAudioElement>(null);
  const speechTokenRef = useRef(0);

  const activeAudio = audioList.find((audio) => audio.id === activeId) ?? null;
  const activeScript = activeAudio?.script ?? null;
  const hasServerAudio = Boolean(activeScript?.audioUrl);

  useEffect(() => {
    return () => {
      speechTokenRef.current += 1;
      window.speechSynthesis?.cancel();
    };
  }, []);

  async function generate() {
    setGenerating(true);
    try {
      const response = await fetch("/api/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notebookId }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Die Audio-Übersicht konnte nicht erstellt werden.";
        throw new Error(message);
      }
      toast.success("Audio-Übersicht erstellt");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unbekannter Fehler.");
    } finally {
      setGenerating(false);
    }
  }

  function stopPlayback() {
    speechTokenRef.current += 1;
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    setIsPlaying(false);
  }

  function speakLine(audio: WorkspaceAudio, index: number) {
    const script = audio.script;
    const line = script?.lines[index];
    if (!script || !line) {
      return;
    }

    if (script.audioUrl) {
      const element = audioRef.current;
      if (!element) {
        return;
      }
      setActiveId(audio.id);
      setActiveLine(index);
      setIsPlaying(true);
      if (element.dataset.audioId !== audio.id) {
        element.dataset.audioId = audio.id;
        element.src = `/api/audio/${audio.id}/full`;
        element.load();
      }
      if (Number.isFinite(element.duration) && element.duration > 0) {
        element.currentTime = (index / script.lines.length) * element.duration;
      }
      void element.play().catch(() => {
        setIsPlaying(false);
        toast.error("Die Audiodatei konnte nicht abgespielt werden.");
      });
      return;
    }

    if (!("speechSynthesis" in window)) {
      toast.error("Dein Browser unterstützt keine Sprachausgabe.");
      return;
    }

    setActiveId(audio.id);
    setActiveLine(index);
    setIsPlaying(true);
    speechTokenRef.current += 1;
    const token = speechTokenRef.current;
    window.speechSynthesis.cancel();

    const voices = window.speechSynthesis.getVoices();
    const german = voices.filter((voice) => voice.lang.toLowerCase().startsWith("de"));
    const voice =
      line.speaker === "host" ? (german[0] ?? voices[0]) : (german[1] ?? german[0] ?? voices[0]);

    const utterance = new SpeechSynthesisUtterance(line.text);
    utterance.lang = "de-DE";
    utterance.rate = 1;
    utterance.pitch = line.speaker === "host" ? 1.05 : 0.95;
    if (voice) {
      utterance.voice = voice;
    }
    utterance.onend = () => {
      if (speechTokenRef.current !== token) {
        return;
      }
      const next = index + 1;
      if (next < script.lines.length) {
        speakLine(audio, next);
      } else {
        setIsPlaying(false);
      }
    };
    utterance.onerror = () => {
      if (speechTokenRef.current === token) {
        setIsPlaying(false);
        toast.error("Die Sprachausgabe wurde unterbrochen.");
      }
    };
    window.speechSynthesis.speak(utterance);
  }

  function togglePlay() {
    if (isPlaying) {
      if (activeScript?.audioUrl) {
        audioRef.current?.pause();
      } else {
        window.speechSynthesis?.pause();
      }
      setIsPlaying(false);
      return;
    }

    if (activeAudio && activeScript) {
      if (activeScript.audioUrl) {
        void audioRef.current?.play();
        setIsPlaying(true);
      } else if (window.speechSynthesis?.paused) {
        window.speechSynthesis.resume();
        setIsPlaying(true);
      } else {
        speakLine(activeAudio, activeLine);
      }
      return;
    }

    const first = audioList.find(
      (audio) => audio.status === "READY" && (audio.script?.lines.length ?? 0) > 0,
    );
    if (first) {
      speakLine(first, 0);
    }
  }

  function skip(direction: -1 | 1) {
    if (!activeAudio || !activeScript) {
      return;
    }
    const next = Math.min(Math.max(0, activeLine + direction), activeScript.lines.length - 1);
    speakLine(activeAudio, next);
  }

  function handleTimeUpdate() {
    const element = audioRef.current;
    const audio = activeAudio;
    if (
      !element ||
      !audio?.script?.audioUrl ||
      !Number.isFinite(element.duration) ||
      element.duration <= 0
    ) {
      return;
    }
    const ratio = element.currentTime / element.duration;
    const index = Math.min(
      audio.script.lines.length - 1,
      Math.floor(ratio * audio.script.lines.length),
    );
    if (index >= 0) {
      setActiveLine(index);
    }
  }

  function remove(audio: WorkspaceAudio) {
    stopPlayback();
    startTransition(async () => {
      const result = await deleteAudioOverview(audio.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (activeId === audio.id) {
        setActiveId(null);
      }
      toast.success("Audio-Übersicht gelöscht");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium">Audio-Übersicht</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            Ein Podcast-Dialog aus deinen Quellen, mit Sprachausgabe oder Browser-Stimmen.
          </p>
        </div>
        <Button
          size="icon-sm"
          variant="outline"
          onClick={generate}
          disabled={generating || readySources === 0}
          aria-label="Audio-Übersicht erstellen"
        >
          {generating ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
        </Button>
      </div>

      {/* biome-ignore lint/a11y/useMediaCaption: The full transcript is rendered next to the player. */}
      <audio
        ref={audioRef}
        onEnded={() => setIsPlaying(false)}
        onTimeUpdate={handleTimeUpdate}
        className="hidden"
        preload="metadata"
      />

      {audioList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-5 text-center">
          <Headphones className="mx-auto mb-2 size-7 text-muted-foreground" />
          <p className="text-sm font-medium">Noch keine Audio-Übersicht</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {readySources === 0
              ? "Füge zuerst eine fertig verarbeitete Quelle hinzu."
              : "Erzeuge ein kurzes Gespräch über die wichtigsten Inhalte."}
          </p>
          <Button
            size="sm"
            className="mt-3 gap-1.5"
            onClick={generate}
            disabled={generating || readySources === 0}
          >
            {generating ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <AudioLines className="size-3.5" />
            )}
            Audio erstellen
          </Button>
        </div>
      ) : null}

      {audioList.map((audio) => {
        const script = audio.script;
        const isActive = audio.id === activeId;
        return (
          <article
            key={audio.id}
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="flex items-center gap-2 px-3 py-2.5">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full",
                  isActive && isPlaying
                    ? "bg-primary text-primary-foreground"
                    : "bg-primary/10 text-primary",
                )}
              >
                <Headphones className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold">{audio.title}</p>
                <p className="text-[10px] text-muted-foreground">
                  {audio.status === "READY"
                    ? `${script?.lines.length ?? 0} Zeilen · ${relativeTime(audio.createdAt)}`
                    : audio.status === "GENERATING"
                      ? "Wird erzeugt …"
                      : audio.status === "ERROR"
                        ? "Fehler bei der Erstellung"
                        : "Entwurf"}
                </p>
              </div>
              {audio.status === "READY" && script ? (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => speakLine(audio, isActive ? activeLine : 0)}
                  aria-label="Audio abspielen"
                >
                  <Play className="size-3.5" />
                </Button>
              ) : null}
              <Button
                size="icon-sm"
                variant="ghost"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => remove(audio)}
                disabled={isPending}
                aria-label="Audio-Übersicht löschen"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>

            {audio.status === "ERROR" ? (
              <div className="border-t border-border bg-destructive/5 px-3 py-2 text-[11px] leading-relaxed text-destructive">
                {audio.error ?? "Die Audio-Übersicht konnte nicht erstellt werden."}
              </div>
            ) : null}

            {audio.status === "READY" && script ? (
              <>
                {isActive && script.lines.length > 0 ? (
                  <div className="flex items-center justify-center gap-3 border-t border-border bg-muted/30 px-3 py-2">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => skip(-1)}
                      aria-label="Vorherige Zeile"
                    >
                      <SkipBack className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      className="rounded-full"
                      onClick={togglePlay}
                      aria-label={isPlaying ? "Pause" : "Abspielen"}
                    >
                      {isPlaying ? (
                        <Pause className="size-4" />
                      ) : (
                        <Play className="size-4 translate-x-0.5" />
                      )}
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => skip(1)}
                      aria-label="Nächste Zeile"
                    >
                      <SkipForward className="size-4" />
                    </Button>
                    <Badge variant="secondary">
                      {activeLine + 1}/{script.lines.length}
                    </Badge>
                    {!hasServerAudio ? <Badge variant="outline">Browser-Stimmen</Badge> : null}
                  </div>
                ) : null}

                <div className="max-h-64 overflow-y-auto border-t border-border px-3 py-2 scrollbar-thin">
                  {script.lines.map((line, index) => (
                    <button
                      key={`${audio.id}-${index}`}
                      type="button"
                      onClick={() => speakLine(audio, index)}
                      className={cn(
                        "flex w-full min-w-0 gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
                        isActive && activeLine === index ? "bg-primary/8" : "hover:bg-muted/50",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 text-[9px] font-semibold uppercase tracking-wide",
                          line.speaker === "host"
                            ? "text-primary"
                            : "text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {line.speaker === "host" ? "Moderation" : "Experte"}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-[11px] leading-relaxed text-muted-foreground">
                        {line.text}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </article>
        );
      })}

      {audioList.length > 0 ? (
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          onClick={generate}
          disabled={generating || readySources === 0}
        >
          {generating ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <AudioLines className="size-3.5" />
          )}
          Neue Audio-Übersicht
        </Button>
      ) : null}
    </div>
  );
}
