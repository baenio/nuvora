import "server-only";

import { lookup } from "node:dns/promises";
import * as cheerio from "cheerio";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { z } from "zod";
import { MAX_TEXT_CHARS } from "@/lib/constants";
import { truncate } from "@/lib/utils";

export type ExtractedDocument = {
  title: string | null;
  content: string;
  pages: Array<{ page: number; text: string }> | null;
  metadata: Record<string, string | number | boolean> | null;
};

function isPrivateIpv4(address: string): boolean {
  const parts = address.split(".").map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) {
    return true;
  }

  const [first, second] = parts;
  if (first === 10 || first === 127 || first === 0) {
    return true;
  }
  if (first === 169 && second === 254) {
    return true;
  }
  if (first === 172 && second !== undefined && second >= 16 && second <= 31) {
    return true;
  }
  if (first === 192 && second === 168) {
    return true;
  }
  return false;
}

function isPrivateAddress(address: string): boolean {
  const normalized = address.toLowerCase();
  if (normalized === "::1" || normalized === "::" || normalized.startsWith("fe80:")) {
    return true;
  }
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  if (normalized.includes(".")) {
    return isPrivateIpv4(normalized);
  }
  return false;
}

async function assertSafeUrl(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Nur HTTP- und HTTPS-Adressen sind erlaubt.");
  }

  const hostname = url.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost")
  ) {
    throw new Error("Diese Adresse ist aus Sicherheitsgründen nicht erlaubt.");
  }

  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error("Diese Adresse ist aus Sicherheitsgründen nicht erlaubt.");
  }
}

export async function fetchPublicUrl(input: string): Promise<Response> {
  let current = new URL(input);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await assertSafeUrl(current);

    const response = await fetch(current, {
      redirect: "manual",
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; Nuvora/1.0; +https://nuvora.google.com) AppleWebKit/537.36",
        accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "accept-language": "de-DE,de;q=0.9",
      },
      signal: AbortSignal.timeout(20_000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return response;
      }
      current = new URL(location, current);
      continue;
    }

    return response;
  }

  throw new Error("Die Adresse leitet zu oft weiter.");
}

function normalizeText(value: string): string {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export async function extractWebsite(input: string): Promise<ExtractedDocument> {
  const response = await fetchPublicUrl(input);
  if (!response.ok) {
    throw new Error(`Die Website antwortete mit Status ${response.status}.`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
    throw new Error("Diese Adresse liefert keinen lesbaren Text.");
  }

  const html = await response.text();
  if (contentType.includes("text/plain")) {
    return {
      title: null,
      content: truncate(normalizeText(html), MAX_TEXT_CHARS),
      pages: null,
      metadata: { url: input },
    };
  }

  const $ = cheerio.load(html);
  const title =
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").first().text().trim() ||
    null;
  const description =
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim() ||
    "";

  $("script, style, noscript, svg, iframe, form, nav, footer, header, aside").remove();
  $("br").replaceWith("\n");

  const root = $("article").first().length > 0 ? $("article").first() : $("main").first();
  const container = root.length > 0 ? root : $("body");
  container.find("p, div, li, h1, h2, h3, h4, h5, h6, tr, blockquote").each((_, element) => {
    $(element).append("\n");
  });

  const content = normalizeText(container.text());

  return {
    title,
    content: truncate(content, MAX_TEXT_CHARS),
    pages: null,
    metadata: {
      url: input,
      description: truncate(description, 300),
    },
  };
}

export function parseYouTubeId(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.hostname.includes("youtu.be")) {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id ?? null;
    }
    if (url.hostname.includes("youtube.com")) {
      const v = url.searchParams.get("v");
      if (v) {
        return v;
      }
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") {
        return parts[1] ?? null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

const YOUTUBE_HEADERS = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "accept-language": "de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7",
  cookie: "CONSENT=YES+cb.20210328-17-p0.en+FX+917; SOCS=CAI",
};

const youtubePlayerSchema = z.object({
  playabilityStatus: z
    .object({
      status: z.string().optional(),
      reason: z.string().optional(),
    })
    .optional(),
  videoDetails: z
    .object({
      title: z.string().optional(),
      shortDescription: z.string().optional(),
    })
    .optional(),
  captions: z
    .object({
      playerCaptionsTracklistRenderer: z
        .object({
          captionTracks: z
            .array(
              z.object({
                baseUrl: z.string(),
                languageCode: z.string().optional(),
                kind: z.string().optional(),
              }),
            )
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

const youtubeCaptionsSchema = z.object({
  events: z
    .array(
      z.object({
        tStartMs: z.number().optional(),
        segs: z.array(z.object({ utf8: z.string().optional() })).optional(),
      }),
    )
    .optional(),
});

type YouTubePlayer = z.infer<typeof youtubePlayerSchema>;
type YouTubeCaptionTrack = NonNullable<
  NonNullable<
    NonNullable<YouTubePlayer["captions"]>["playerCaptionsTracklistRenderer"]
  >["captionTracks"]
>[number];

function extractJsonAfter(html: string, marker: string): unknown | null {
  const markerIndex = html.indexOf(marker);
  if (markerIndex < 0) {
    return null;
  }

  const start = html.indexOf("{", markerIndex);
  if (start < 0) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < html.length; index += 1) {
    const char = html[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const candidate = html.slice(start, index + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

async function fetchYouTubeTitle(videoId: string): Promise<string | null> {
  try {
    const response = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) {
      return null;
    }
    const data: unknown = await response.json();
    if (data && typeof data === "object" && "title" in data && typeof data.title === "string") {
      return data.title;
    }
    return null;
  } catch {
    return null;
  }
}

function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function parseCaptionJson(payload: string): string[] {
  const parsed = youtubeCaptionsSchema.safeParse(JSON.parse(payload));
  if (!parsed.success) {
    return [];
  }

  return (parsed.data.events ?? [])
    .map((event) => {
      const text = (event.segs ?? [])
        .map((segment) => segment.utf8 ?? "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) {
        return null;
      }
      return `[${formatTimestamp((event.tStartMs ?? 0) / 1000)}] ${text}`;
    })
    .filter((line): line is string => line !== null);
}

function parseCaptionXml(payload: string): string[] {
  const $ = cheerio.load(payload, { xmlMode: true });
  const lines: string[] = [];

  $("text").each((_, element) => {
    const start = Number.parseFloat($(element).attr("start") ?? "0");
    const text = $(element).text().replace(/\s+/g, " ").trim();
    if (text) {
      lines.push(`[${formatTimestamp(Number.isFinite(start) ? start : 0)}] ${text}`);
    }
  });

  return lines;
}

async function fetchCaptionLines(track: YouTubeCaptionTrack): Promise<string[]> {
  const captionUrl = new URL(track.baseUrl);
  captionUrl.searchParams.set("fmt", "json3");

  const response = await fetch(captionUrl, {
    headers: YOUTUBE_HEADERS,
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error("Untertitel konnten nicht geladen werden.");
  }

  const payload = await response.text();
  if (!payload.trim()) {
    return [];
  }

  if (payload.trimStart().startsWith("{")) {
    try {
      return parseCaptionJson(payload);
    } catch {
      return [];
    }
  }

  return parseCaptionXml(payload);
}

function pickCaptionTrack(player: YouTubePlayer): YouTubeCaptionTrack | null {
  const tracks = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  if (tracks.length === 0) {
    return null;
  }

  const german = tracks.find((track) => track.languageCode?.toLowerCase().startsWith("de"));
  return german ?? tracks[0] ?? null;
}

async function transcribeYouTubeWithGateway(
  videoId: string,
  modelId?: string,
): Promise<string | null> {
  const token = process.env.VERCEL_OIDC_TOKEN ?? process.env.AI_GATEWAY_API_KEY;
  if (!token) {
    return null;
  }

  const models = [modelId ?? "google/gemini-2.5-flash"];

  for (const model of models) {
    try {
      const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 16_000,
          messages: [
            {
              role: "system",
              content:
                "Du bist ein präziser Transkriptionsdienst. Gib ausschließlich das vollständige gesprochene Transkript des Videos wieder, ohne Zusammenfassung, Einleitung oder Kommentar.",
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Transkribiere den gesamten gesprochenen Inhalt dieses Videos vollständig und wortgetreu auf Deutsch. Wenn das Video in einer anderen Sprache gesprochen wird, transkribiere in der Originalsprache. Gib nur das Transkript aus.",
                },
                {
                  type: "file",
                  file: {
                    file_data: `https://www.youtube.com/watch?v=${videoId}`,
                    media_type: "video/mp4",
                  },
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(35_000),
      });

      if (!response.ok) {
        continue;
      }

      const payload: unknown = await response.json();
      if (
        !payload ||
        typeof payload !== "object" ||
        !("choices" in payload) ||
        !Array.isArray(payload.choices)
      ) {
        continue;
      }

      const choice = payload.choices[0];
      if (
        !choice ||
        typeof choice !== "object" ||
        !("message" in choice) ||
        !choice.message ||
        typeof choice.message !== "object" ||
        !("content" in choice.message) ||
        typeof choice.message.content !== "string"
      ) {
        continue;
      }

      const transcript = choice.message.content.trim();
      if (transcript.length >= 500) {
        return transcript;
      }
    } catch {
      // Try the next Gateway model or fall back to captions.
    }
  }

  return null;
}
async function fetchInnertubePlayer(videoId: string): Promise<YouTubePlayer | null> {
  try {
    const response = await fetch(
      "https://www.youtube.com/youtubei/v1/player?key=AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8&prettyPrint=false",
      {
        method: "POST",
        headers: {
          ...YOUTUBE_HEADERS,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB",
              clientVersion: "2.20240304.00.00",
              hl: "de",
              gl: "DE",
            },
          },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        }),
        signal: AbortSignal.timeout(20_000),
      },
    );

    if (!response.ok) {
      return null;
    }

    const parsed = youtubePlayerSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
function cleanJinaText(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/#[\p{L}\p{N}_]+/gu, "")
    .replace(/…more[\s\S]*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJinaVideo(
  videoId: string,
): Promise<{ title: string | null; description: string } | null> {
  try {
    const target = `https://www.youtube.com/watch?v=${videoId}`;
    const response = await fetch(`https://r.jina.ai/${target}`, {
      headers: {
        "user-agent": YOUTUBE_HEADERS["user-agent"],
        accept: "text/plain",
        "x-respond-with": "markdown",
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return null;
    }

    const text = await response.text();
    const titleMatch = text.match(/^Title:\s*(.+)$/m);
    const contentIndex = text.indexOf("Markdown Content:");
    const content = contentIndex >= 0 ? text.slice(contentIndex) : text;
    const viewsIndex = content.indexOf("views •");
    let descriptionBlock = viewsIndex >= 0 ? content.slice(viewsIndex) : content;

    const firstNewline = descriptionBlock.indexOf("\n");
    if (firstNewline >= 0) {
      descriptionBlock = descriptionBlock.slice(firstNewline + 1);
    }

    const stopMatch = descriptionBlock.search(/\n\s*(?:Transcript|Show transcript|…more|more)\b/i);
    if (stopMatch >= 0) {
      descriptionBlock = descriptionBlock.slice(0, stopMatch);
    }

    const description = cleanJinaText(descriptionBlock).slice(0, 5_000);
    return {
      title: titleMatch?.[1]?.trim() ?? null,
      description,
    };
  } catch {
    return null;
  }
}
export async function extractYouTube(input: string, modelId?: string): Promise<ExtractedDocument> {
  const videoId = parseYouTubeId(input);
  if (!videoId) {
    throw new Error("Die YouTube-URL konnte nicht erkannt werden.");
  }

  const oembedTitle = await fetchYouTubeTitle(videoId);
  const gatewayTranscript = await transcribeYouTubeWithGateway(videoId, modelId);
  if (gatewayTranscript) {
    return {
      title: oembedTitle,
      content: truncate(normalizeText(gatewayTranscript), MAX_TEXT_CHARS),
      pages: null,
      metadata: {
        url: input,
        videoId,
        source: "gateway-transcript",
      },
    };
  }

  const watchUrl = new URL("https://www.youtube.com/watch");
  watchUrl.searchParams.set("v", videoId);
  watchUrl.searchParams.set("hl", "de");
  watchUrl.searchParams.set("gl", "DE");
  watchUrl.searchParams.set("bpctr", "9999999999");

  let html = "";
  try {
    const response = await fetch(watchUrl, {
      headers: YOUTUBE_HEADERS,
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      html = await response.text();
    }
  } catch {
    html = "";
  }
  const parsedPlayer = youtubePlayerSchema.safeParse(
    extractJsonAfter(html, "ytInitialPlayerResponse"),
  );
  const player = parsedPlayer.success ? parsedPlayer.data : {};
  const innertubePlayer = await fetchInnertubePlayer(videoId);

  let title =
    player.videoDetails?.title?.trim() ||
    innertubePlayer?.videoDetails?.title?.trim() ||
    oembedTitle;

  let lines: string[] = [];
  let source: "captions" | "description" = "captions";
  let language: string | null = null;

  const track =
    pickCaptionTrack(player) ?? (innertubePlayer ? pickCaptionTrack(innertubePlayer) : null);
  if (track) {
    try {
      lines = await fetchCaptionLines(track);
      language = track.languageCode ?? null;
    } catch {
      lines = [];
    }
  }

  if (lines.length === 0) {
    const description =
      player.videoDetails?.shortDescription?.trim() ||
      innertubePlayer?.videoDetails?.shortDescription?.trim() ||
      "";
    if (description.length >= 120) {
      source = "description";
      lines = description
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean);
    }
  }

  if (lines.length === 0) {
    const jina = await fetchJinaVideo(videoId);
    if (jina?.description && jina.description.length >= 60) {
      source = "description";
      lines = [jina.description];
      title = title || jina.title;
    }
  }

  if (lines.length === 0) {
    throw new Error(
      "Für dieses Video ist kein Transkript und keine ausreichende Beschreibung verfügbar.",
    );
  }

  const content = normalizeText(
    source === "captions"
      ? lines.join("\n")
      : `Beschreibung des Videos „${title ?? videoId}“:\n\n${lines.join("\n\n")}`,
  );

  return {
    title,
    content: truncate(content, MAX_TEXT_CHARS),
    pages: null,
    metadata: {
      url: input,
      videoId,
      source,
      language: language ?? "unbekannt",
      segments: lines.length,
    },
  };
}
export async function extractDocument(input: {
  buffer: Uint8Array;
  fileName: string;
  mimeType: string;
}): Promise<ExtractedDocument> {
  const lower = input.fileName.toLowerCase();
  const buffer = Buffer.from(input.buffer);

  if (lower.endsWith(".pdf") || input.mimeType === "application/pdf") {
    const result = await extractText(input.buffer, { mergePages: false });
    const pages = result.text.map((text, index) => ({
      page: index + 1,
      text: normalizeText(text),
    }));
    return {
      title: input.fileName.replace(/\.pdf$/i, ""),
      content: pages.map((page) => page.text).join("\n\n"),
      pages,
      metadata: { totalPages: result.totalPages },
    };
  }

  if (
    lower.endsWith(".docx") ||
    input.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return {
      title: input.fileName.replace(/\.docx$/i, ""),
      content: truncate(normalizeText(result.value), MAX_TEXT_CHARS),
      pages: null,
      metadata: null,
    };
  }

  if (lower.endsWith(".md") || lower.endsWith(".markdown") || input.mimeType === "text/markdown") {
    return {
      title: input.fileName.replace(/\.(md|markdown)$/i, ""),
      content: truncate(
        normalizeText(buffer.toString("utf8").replace(/^\uFEFF/, "")),
        MAX_TEXT_CHARS,
      ),
      pages: null,
      metadata: null,
    };
  }

  if (lower.endsWith(".txt") || input.mimeType.startsWith("text/")) {
    return {
      title: input.fileName.replace(/\.txt$/i, ""),
      content: truncate(
        normalizeText(buffer.toString("utf8").replace(/^\uFEFF/, "")),
        MAX_TEXT_CHARS,
      ),
      pages: null,
      metadata: null,
    };
  }

  throw new Error("Dieser Dateityp wird nicht unterstützt.");
}
