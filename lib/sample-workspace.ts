import "server-only";

import { put } from "@vercel/blob";
import { after } from "next/server";
import type { SessionUser } from "@/lib/auth/session";
import { getRawDb } from "@/lib/db";
import { ingestSource } from "@/lib/ingestion/pipeline";
import { SAMPLE_COLA_AUDIO_BASE64 } from "@/lib/sample-audio";
import { SAMPLE_BANANA_PDF_BASE64 } from "@/lib/sample-file";

const TEA_TEXT = `Tee ist eines der ältesten Getränke der Welt. Der Legende nach entdeckte ein chinesischer Kaiser vor Jahrtausenden zufällig, dass getrocknete Teeblätter in heißem Wasser ein aromatisches Getränk ergeben. Heute wird Tee vor allem in China, Indien, Kenia und Sri Lanka angebaut.

Die wichtigsten Teesorten stammen von der Teepflanze Camellia sinensis. Grüner Tee wird kaum fermentiert und schmeckt frisch und grasig. Schwarzer Tee wird vollständig fermentiert und erhält dadurch kräftige, malzige Aromen. Oolong liegt dazwischen, während weißer Tee aus jungen Knospen hergestellt wird.

Entscheidend für den Geschmack sind Wassertemperatur und Ziehzeit. Grüner Tee wird oft bei 70 bis 80 Grad aufgegossen, schwarzer Tee bei etwa 90 bis 95 Grad. Zu langes Ziehen macht den Tee bitter. Kräuter- und Früchtetees enthalten dagegen meist kein Koffein, weil sie nicht aus der Teepflanze stammen.`;

const SPAGHETTI_YOUTUBE_URL = "https://www.youtube.com/watch?v=UKhgXMo3pqE";
const FLAMMKUCHEN_URL = "https://de.wikipedia.org/wiki/Flammkuchen";

function samplePdfBytes(): Uint8Array {
  return new Uint8Array(Buffer.from(SAMPLE_BANANA_PDF_BASE64, "base64"));
}

function sampleAudioBytes(): Uint8Array {
  return new Uint8Array(Buffer.from(SAMPLE_COLA_AUDIO_BASE64, "base64"));
}

export async function createSampleWorkspace(user: SessionUser): Promise<string> {
  const db = getRawDb();
  const notebook = await db.notebook.create({
    data: {
      ownerId: user.id,
      title: "Essen & Trinken",
      description:
        "Fünf Beispiele als PDF, Text, Website, YouTube-Video und Audio. Alle Quellen werden wie manuell hinzugefügte Quellen verarbeitet.",
    },
  });

  const pdfBytes = samplePdfBytes();
  const pdfBlob = await put(
    `samples/${user.id}/${notebook.id}/bananen.pdf`,
    Buffer.from(pdfBytes),
    {
      access: "private",
      addRandomSuffix: true,
      contentType: "application/pdf",
    },
  );

  const audioBytes = sampleAudioBytes();
  const audioBlob = await put(
    `samples/${user.id}/${notebook.id}/cola.mp3`,
    Buffer.from(audioBytes),
    {
      access: "private",
      addRandomSuffix: true,
      contentType: "audio/mpeg",
    },
  );

  const pdfSource = await db.source.create({
    data: {
      notebookId: notebook.id,
      kind: "PDF",
      status: "PENDING",
      title: "Bananen (PDF-Datei)",
      blobUrl: pdfBlob.url,
      fileName: "bananen.pdf",
      mimeType: "application/pdf",
      fileSize: pdfBytes.byteLength,
      wordCount: 0,
    },
  });

  const textSource = await db.source.create({
    data: {
      notebookId: notebook.id,
      kind: "TEXT",
      status: "PENDING",
      title: "Tee (Text)",
      content: TEA_TEXT,
      wordCount: 0,
    },
  });

  const websiteSource = await db.source.create({
    data: {
      notebookId: notebook.id,
      kind: "URL",
      status: "PENDING",
      title: "Flammkuchen (Website)",
      originalUrl: FLAMMKUCHEN_URL,
      wordCount: 0,
    },
  });

  const youtubeSource = await db.source.create({
    data: {
      notebookId: notebook.id,
      kind: "YOUTUBE",
      status: "PENDING",
      title: "Spaghetti (YouTube)",
      originalUrl: SPAGHETTI_YOUTUBE_URL,
      wordCount: 0,
    },
  });

  const audioSource = await db.source.create({
    data: {
      notebookId: notebook.id,
      kind: "AUDIO",
      status: "PENDING",
      title: "Cola (Audio)",
      blobUrl: audioBlob.url,
      fileName: "cola.mp3",
      mimeType: "audio/mpeg",
      fileSize: audioBytes.byteLength,
      wordCount: 0,
    },
  });

  after(async () => {
    const results = await Promise.allSettled([
      ingestSource({
        sourceId: pdfSource.id,
        userId: user.id,
        userKind: user.kind,
        buffer: pdfBytes,
        fileName: "bananen.pdf",
        mimeType: "application/pdf",
      }),
      ingestSource({
        sourceId: textSource.id,
        userId: user.id,
        userKind: user.kind,
      }),
      ingestSource({
        sourceId: websiteSource.id,
        userId: user.id,
        userKind: user.kind,
      }),
      ingestSource({
        sourceId: youtubeSource.id,
        userId: user.id,
        userKind: user.kind,
      }),
      ingestSource({
        sourceId: audioSource.id,
        userId: user.id,
        userKind: user.kind,
        buffer: audioBytes,
        fileName: "cola.mp3",
        mimeType: "audio/mpeg",
      }),
    ]);

    for (const result of results) {
      if (result.status === "rejected") {
        console.error("Sample source ingestion failed", result.reason);
      }
    }
  });

  return notebook.id;
}
