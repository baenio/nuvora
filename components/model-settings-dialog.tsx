"use client";

import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { useModelSettings } from "@/components/model-settings-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { DEFAULT_MODEL_SETTINGS, MODEL_OPTIONS, MODEL_TASKS, type ModelTask } from "@/lib/models";

const TASK_LABELS: Record<ModelTask, string> = {
  chat: "Chat",
  studio: "Studio-Ausgaben",
  speech: "Sprachausgabe",
  youtube: "YouTube-Transkription",
  transcription: "Audio-Transkription",
};

export function ModelSettingsDialog() {
  const [open, setOpen] = useState(false);
  const { settings, setModel, reset } = useModelSettings();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="KI-Modelle"
          title="KI-Modelle"
        >
          <SlidersHorizontal className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>KI-Modelle</DialogTitle>
          <DialogDescription>
            Freie und günstige Modelle sind voreingestellt. Änderungen gelten nur für diese Sitzung
            und werden beim Neuladen zurückgesetzt.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {MODEL_TASKS.map((task) => (
            <div key={task} className="flex flex-col gap-1.5">
              <label htmlFor={`model-${task}`} className="text-xs font-medium">
                {TASK_LABELS[task]}
              </label>
              <select
                id={`model-${task}`}
                value={settings[task]}
                onChange={(event) => setModel(task, event.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/30"
              >
                {MODEL_OPTIONS[task].map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label} · {option.note}
                  </option>
                ))}
              </select>
              {settings[task] !== DEFAULT_MODEL_SETTINGS[task] ? (
                <span className="text-[10px] text-muted-foreground">
                  Standard: {DEFAULT_MODEL_SETTINGS[task]}
                </span>
              ) : null}
            </div>
          ))}

          <p className="rounded-lg bg-muted/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Embeddings verwenden fest Qwen 3 Embedding 0.6B, damit der bestehende Quellenindex
            konsistent bleibt. Kurzvideos werden als MP4 im Browser aus den Gateway-generierten
            Folien und der Sprachausgabe gerendert.
          </p>
        </div>

        <div className="flex justify-between gap-2">
          <Button type="button" variant="ghost" className="gap-1.5" onClick={reset}>
            <RotateCcw className="size-4" />
            Zurücksetzen
          </Button>
          <Button type="button" onClick={() => setOpen(false)}>
            Schließen
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
