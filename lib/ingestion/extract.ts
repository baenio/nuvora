import "server-only";

import { lookup } from "node:dns/promises";
import * as cheerio from "cheerio";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { fetchTranscript } from "youtube-transcript";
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
          "Mozilla/5.0 (compatible; NotebookLM/1.0; +https://notebooklm.google.com) AppleWebKit/537.36",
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

export async function extractYouTube(input: string): Promise<ExtractedDocument> {
  const videoId = parseYouTubeId(input);
  if (!videoId) {
    throw new Error("Die YouTube-URL konnte nicht erkannt werden.");
  }

  let transcript = await fetchTranscript(videoId, { lang: "de" }).catch(async () => {
    return fetchTranscript(videoId);
  });

  if (!transcript || transcript.length === 0) {
    throw new Error("Für dieses Video ist kein Transkript verfügbar.");
  }

  transcript = transcript.filter((entry) => entry.text.trim().length > 0);
  const content = normalizeText(
    transcript
      .map((entry) => `[${formatTimestamp(entry.offset / 1000)}] ${entry.text.trim()}`)
      .join("\n"),
  );

  const title = await fetchYouTubeTitle(videoId);

  return {
    title,
    content: truncate(content, MAX_TEXT_CHARS),
    pages: null,
    metadata: {
      url: input,
      videoId,
      segments: transcript.length,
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
