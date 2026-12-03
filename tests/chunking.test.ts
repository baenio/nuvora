import { describe, expect, it } from "vitest";
import { chunkText, countWords } from "@/lib/chunking";
import { CHUNK_TARGET_CHARS } from "@/lib/constants";

describe("chunkText", () => {
  it("keeps offsets aligned with the source text", () => {
    const text = `${"Ein langer Absatz über Kaffee und Handel. ".repeat(80)}\n\n${"Ein zweiter Absatz über Klima und Politik. ".repeat(60)}`;
    const chunks = chunkText(text);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeGreaterThan(0);
      expect(text.slice(chunk.startOffset, chunk.endOffset)).toBe(chunk.content);
      expect(chunk.tokenCount).toBeGreaterThan(0);
    }
  });

  it("attaches page numbers to chunks", () => {
    const pages = [
      { page: 1, text: "Seite eins beschreibt die Grundlagen. ".repeat(40) },
      { page: 2, text: "Seite zwei vertieft das Thema. ".repeat(40) },
    ];
    const pageStarts = [
      { page: 1, offset: 0 },
      { page: 2, offset: pages[0]?.text.length ?? 0 + 2 },
    ];
    const combined = pages.map((page) => page.text).join("\n\n");
    const chunks = chunkText(combined, { pageStarts });

    expect(chunks.some((chunk) => chunk.page === 1)).toBe(true);
    expect(chunks.some((chunk) => chunk.page === 2)).toBe(true);
  });

  it("respects the target size for long text", () => {
    const text = "Satz mit Inhalt. ".repeat(800);
    const chunks = chunkText(text);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(CHUNK_TARGET_CHARS + 2);
    }
  });

  it("returns no chunks for empty text", () => {
    expect(chunkText("   \n\n  ")).toEqual([]);
  });
});

describe("countWords", () => {
  it("counts German words including umlauts", () => {
    expect(countWords("Über Kaffee und Klima.")).toBe(4);
  });
});
