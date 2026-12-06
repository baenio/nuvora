import { experimental_getVideoStatus } from "ai";
import { getVideoModelById } from "@/lib/ai/provider";
import { touchSession } from "@/lib/auth/session";
import { getUserDb } from "@/lib/db";
import { putStorageObject } from "@/lib/storage";
import { getErrorMessage } from "@/lib/utils";
import { idParamSchema } from "@/lib/validation";
import { parseVideoJob } from "@/lib/video-job";

export const runtime = "nodejs";
export const maxDuration = 60;

type VideoFile =
  | { type: "uploaded"; mediaType: string }
  | { type: "url"; url: string; mediaType: string }
  | { type: "base64"; data: string; mediaType: string }
  | { type: "binary"; data: Uint8Array; mediaType: string };

async function readVideoFile(video: VideoFile): Promise<{ bytes: Uint8Array; mimeType: string }> {
  if (video.type === "url") {
    const response = await fetch(video.url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      throw new Error(`Video-Download fehlgeschlagen (${response.status}).`);
    }
    return {
      bytes: new Uint8Array(await response.arrayBuffer()),
      mimeType: video.mediaType || "video/mp4",
    };
  }
  if (video.type === "base64") {
    return {
      bytes: new Uint8Array(Buffer.from(video.data, "base64")),
      mimeType: video.mediaType || "video/mp4",
    };
  }
  if (video.type === "binary") {
    return { bytes: video.data, mimeType: video.mediaType || "video/mp4" };
  }
  throw new Error("Das Video wurde ohne Download-Datei geliefert.");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await touchSession();
  if (!user) {
    return Response.json({ error: "Nicht angemeldet." }, { status: 401 });
  }

  const { id } = await params;
  const parsedId = idParamSchema.safeParse(id);
  if (!parsedId.success) {
    return Response.json({ error: "Ungültige Notebook-ID." }, { status: 400 });
  }

  const db = getUserDb(user);
  let [sources, artifacts] = await Promise.all([
    db.source.findMany({
      where: { notebookId: parsedId.data },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        status: true,
        wordCount: true,
        errorMessage: true,
        updatedAt: true,
      },
    }),
    db.studioOutput.findMany({
      where: { notebookId: parsedId.data },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        notebookId: true,
        title: true,
        kind: true,
        status: true,
        error: true,
        data: true,
        updatedAt: true,
      },
    }),
  ]);

  const videoJobs = artifacts.filter((artifact) => {
    if (artifact.status !== "GENERATING" || artifact.kind !== "VIDEO_OVERVIEW") {
      return false;
    }
    const job = parseVideoJob(artifact.data);
    return Boolean(job && !job.videoFallback);
  });

  if (videoJobs.length > 0) {
    await Promise.all(
      videoJobs.map(async (artifact) => {
        const job = parseVideoJob(artifact.data);
        if (!job) {
          return;
        }
        try {
          const status = await experimental_getVideoStatus(getVideoModelById(job.videoModel), {
            operation: job.videoOperation,
            maxRetries: 0,
            abortSignal: AbortSignal.timeout(20_000),
          });

          if (status.status === "pending") {
            return;
          }

          if (status.status === "error") {
            const message =
              "Das Video konnte nicht erzeugt werden. Bitte versuche es mit einem anderen Modell erneut.";
            await db.studioOutput.update({
              where: { id: artifact.id },
              data: { status: "ERROR", error: message },
            });
            artifact.status = "ERROR";
            artifact.error = message;
            return;
          }

          const generated = status.videos[0];
          if (!generated) {
            throw new Error("Das Video-Modell hat keine Datei geliefert.");
          }

          const file = await readVideoFile(generated);
          const storageKey = await putStorageObject(
            `artifacts/${user.id}/${artifact.notebookId}/${artifact.id}.mp4`,
            Buffer.from(file.bytes),
            file.mimeType,
          );

          await db.studioOutput.update({
            where: { id: artifact.id },
            data: {
              status: "READY",
              content: job.prompt,
              data: JSON.stringify({
                videoModel: job.videoModel,
                prompt: job.prompt,
                videoFallback: false,
              }),
              mediaUrl: storageKey,
              mimeType: file.mimeType,
              error: null,
            },
          });
          artifact.status = "READY";
          artifact.error = null;
        } catch (error) {
          console.error("Video status check failed", getErrorMessage(error));
        }
      }),
    );
  }

  const staleSources = sources.filter(
    (source) =>
      (source.status === "PENDING" || source.status === "PROCESSING") &&
      source.updatedAt.getTime() < Date.now() - 90_000,
  );
  const staleArtifacts = artifacts.filter((artifact) => {
    if (artifact.status !== "PENDING" && artifact.status !== "GENERATING") {
      return false;
    }
    const isGatewayVideo =
      artifact.kind === "VIDEO_OVERVIEW" && parseVideoJob(artifact.data) !== null;
    const maxAge = isGatewayVideo
      ? 10 * 60_000
      : artifact.kind === "VIDEO_OVERVIEW"
        ? 3 * 60_000
        : 90_000;
    return artifact.updatedAt.getTime() < Date.now() - maxAge;
  });

  if (staleSources.length > 0 || staleArtifacts.length > 0) {
    await Promise.all([
      ...staleSources.map((source) =>
        db.source.update({
          where: { id: source.id },
          data: {
            status: "ERROR",
            errorMessage: "Die Verarbeitung hat zu lange gedauert. Bitte versuche es erneut.",
          },
        }),
      ),
      ...staleArtifacts.map((artifact) =>
        db.studioOutput.update({
          where: { id: artifact.id },
          data: {
            status: "ERROR",
            error: "Die Erstellung hat zu lange gedauert. Bitte versuche es erneut.",
          },
        }),
      ),
    ]);

    sources = sources.map((source) =>
      staleSources.some((entry) => entry.id === source.id)
        ? {
            ...source,
            status: "ERROR",
            errorMessage: "Die Verarbeitung hat zu lange gedauert. Bitte versuche es erneut.",
          }
        : source,
    );
    artifacts = artifacts.map((artifact) =>
      staleArtifacts.some((entry) => entry.id === artifact.id)
        ? {
            ...artifact,
            status: "ERROR",
            error: "Die Erstellung hat zu lange gedauert. Bitte versuche es erneut.",
          }
        : artifact,
    );
  }

  if (sources.length === 0 && artifacts.length === 0) {
    const notebook = await db.notebook.findFirst({
      where: { id: parsedId.data },
      select: { id: true },
    });
    if (!notebook) {
      return Response.json({ error: "Notebook nicht gefunden." }, { status: 404 });
    }
  }

  return Response.json({
    sources,
    artifacts: artifacts.map((artifact) => ({
      id: artifact.id,
      title: artifact.title,
      kind: artifact.kind,
      status: artifact.status,
      error: artifact.error,
      updatedAt: artifact.updatedAt,
    })),
  });
}
