"use client";

import { FileText, Globe2, LoaderCircle, Mic, Plus, Upload, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ModelPicker } from "@/components/model-picker";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { MAX_AUDIO_UPLOAD_BYTES } from "@/lib/constants";

type Mode = "file" | "text" | "url" | "youtube" | "audio";

export function AddSourceDialog({
  notebookId,
  trigger,
}: {
  notebookId: string;
  trigger?: React.ReactElement;
}) {
  const { settings: modelSettings, setModel } = useModelSettings();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function reset() {
    setFile(null);
    setTitle("");
    setContent("");
    setUrl("");
    setError(null);
    if (fileRef.current) {
      fileRef.current.value = "";
    }
    if (audioRef.current) {
      audioRef.current.value = "";
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (mode === "audio") {
      const selected = file;
      if (!selected) {
        setError("Bitte wähle eine Audiodatei aus.");
        return;
      }
      if (selected.size > MAX_AUDIO_UPLOAD_BYTES) {
        setError("Audiodateien dürfen höchstens 25 MB groß sein.");
        return;
      }

      setPending(true);
      try {
        const presignResponse = await fetch("/api/sources/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            notebookId,
            fileName: selected.name,
            mimeType: selected.type || "application/octet-stream",
            fileSize: selected.size,
          }),
        });
        const presignData: unknown = await presignResponse.json().catch(() => null);
        if (!presignResponse.ok) {
          const message =
            presignData &&
            typeof presignData === "object" &&
            "error" in presignData &&
            typeof presignData.error === "string"
              ? presignData.error
              : "Der Upload konnte nicht vorbereitet werden.";
          throw new Error(message);
        }
        if (
          !presignData ||
          typeof presignData !== "object" ||
          !("uploadUrl" in presignData) ||
          typeof presignData.uploadUrl !== "string" ||
          !("storageKey" in presignData) ||
          typeof presignData.storageKey !== "string" ||
          !("contentType" in presignData) ||
          typeof presignData.contentType !== "string"
        ) {
          throw new Error("Der Upload konnte nicht vorbereitet werden.");
        }

        const uploadResponse = await fetch(presignData.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": presignData.contentType },
          body: selected,
        });
        if (!uploadResponse.ok) {
          throw new Error("Die Audiodatei konnte nicht hochgeladen werden.");
        }

        const response = await fetch("/api/sources", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "audio",
            notebookId,
            title: title.trim() || undefined,
            fileName: selected.name,
            mimeType: selected.type || presignData.contentType,
            fileSize: selected.size,
            storageKey: presignData.storageKey,
            transcriptionModel: modelSettings.transcription,
          }),
        });
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            data && typeof data === "object" && "error" in data && typeof data.error === "string"
              ? data.error
              : "Die Audioquelle konnte nicht angelegt werden.";
          throw new Error(message);
        }

        toast.success("Quelle hinzugefügt", {
          description: "Die Transkription läuft im Hintergrund.",
        });
        reset();
        setOpen(false);
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unbekannter Fehler.");
      } finally {
        setPending(false);
      }
      return;
    }

    const formData = new FormData();
    formData.set("notebookId", notebookId);
    formData.set("mode", mode);
    formData.set("youtubeModel", modelSettings.youtube);
    formData.set("transcriptionModel", modelSettings.transcription);

    if (mode === "file") {
      const selected = file;
      if (!selected) {
        setError("Bitte wähle eine Datei aus.");
        return;
      }
      formData.set("file", selected);
      if (title.trim()) {
        formData.set("title", title.trim());
      }
    } else if (mode === "text") {
      formData.set("title", title);
      formData.set("content", content);
    } else {
      formData.set("url", url);
      if (title.trim()) {
        formData.set("title", title.trim());
      }
    }

    setPending(true);
    try {
      const response = await fetch("/api/sources", {
        method: "POST",
        body: formData,
      });
      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error
            : "Die Quelle konnte nicht hinzugefügt werden.";
        throw new Error(message);
      }

      toast.success("Quelle hinzugefügt", {
        description: "Die Verarbeitung läuft im Hintergrund.",
      });
      reset();
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unbekannter Fehler.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger ?? (
            <Button size="sm" variant="outline" className="gap-1.5">
              <Plus className="size-3.5" />
              Quelle
            </Button>
          )
        }
      />
      <DialogContent className="max-w-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Quelle hinzufügen</DialogTitle>
          <DialogDescription>
            Lade eine Datei hoch oder füge Text, eine Webseite, ein YouTube-Video oder Audio hinzu.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <Tabs
            value={mode}
            onValueChange={(value) => {
              setMode(value as Mode);
              reset();
            }}
          >
            <TabsList className="grid h-auto grid-cols-5 gap-0.5 p-1">
              <TabsTrigger value="file" className="gap-1 px-1 py-1.5 text-[11px]">
                <FileText className="size-3.5" />
                Datei
              </TabsTrigger>
              <TabsTrigger value="text" className="gap-1 px-1 py-1.5 text-[11px]">
                <FileText className="size-3.5" />
                Text
              </TabsTrigger>
              <TabsTrigger value="url" className="gap-1 px-1 py-1.5 text-[11px]">
                <Globe2 className="size-3.5" />
                Web
              </TabsTrigger>
              <TabsTrigger value="youtube" className="gap-1 px-1 py-1.5 text-[11px]">
                <Video className="size-3.5" />
                YouTube
              </TabsTrigger>
              <TabsTrigger value="audio" className="gap-1 px-1 py-1.5 text-[11px]">
                <Mic className="size-3.5" />
                Audio
              </TabsTrigger>
            </TabsList>

            <TabsContent value="file" className="mt-4 flex flex-col gap-3">
              <FileDrop
                inputRef={fileRef}
                accept=".pdf,.docx,.txt,.md,.markdown,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                file={file}
                onFile={setFile}
                hint="PDF, DOCX, TXT oder Markdown · max. 4 MB"
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="source-file-title">Titel (optional)</Label>
                <Input
                  id="source-file-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Wird sonst aus dem Dateinamen übernommen"
                  maxLength={300}
                />
              </div>
            </TabsContent>

            <TabsContent value="text" className="mt-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="source-text-title">Titel</Label>
                <Input
                  id="source-text-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="z. B. Interview-Notizen"
                  maxLength={160}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="source-text-content">Text</Label>
                <Textarea
                  id="source-text-content"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Füge hier deinen Text ein …"
                  className="min-h-36"
                  required
                />
              </div>
            </TabsContent>

            <TabsContent value="url" className="mt-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="source-url">Webadresse</Label>
                <Input
                  id="source-url"
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://example.com/artikel"
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="source-url-title">Titel (optional)</Label>
                <Input
                  id="source-url-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Wird sonst von der Seite übernommen"
                  maxLength={300}
                />
              </div>
            </TabsContent>

            <TabsContent value="youtube" className="mt-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="source-youtube">YouTube-URL</Label>
                <Input
                  id="source-youtube"
                  type="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                  required
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Es wird das verfügbare Transkript verwendet. Manche Videos stellen keines bereit.
              </p>
              <ModelPicker
                task="youtube"
                value={modelSettings.youtube}
                onChange={(value) => setModel("youtube", value)}
                label="YouTube-Modell"
              />
            </TabsContent>

            <TabsContent value="audio" className="mt-4 flex flex-col gap-3">
              <FileDrop
                inputRef={audioRef}
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.webm,.aac,.flac"
                file={file}
                onFile={setFile}
                hint="MP3, M4A, WAV, OGG, WebM · max. 25 MB"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Audio wird transkribiert und anschließend wie eine Textquelle durchsuchbar.
              </p>
              <ModelPicker
                task="transcription"
                value={modelSettings.transcription}
                onChange={(value) => setModel("transcription", value)}
                label="Transkriptionsmodell"
              />
            </TabsContent>
          </Tabs>

          {error ? (
            <p className="rounded-lg border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              Hinzufügen
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FileDrop({
  inputRef,
  accept,
  file,
  onFile,
  hint,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  accept: string;
  file: File | null;
  onFile: (file: File | null) => void;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center transition-colors hover:border-primary/40 hover:bg-muted/50"
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-card shadow-sm">
        <Upload className="size-4 text-primary" />
      </span>
      <span className="text-sm font-medium">{file ? file.name : "Datei auswählen"}</span>
      <span className="text-[11px] text-muted-foreground">{hint}</span>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
      />
    </button>
  );
}
